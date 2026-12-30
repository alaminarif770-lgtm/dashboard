/* One place for every key, shared by all pages.
 *
 * Keys are entered once (dashboard Settings or Voice Studio) and stored in Firestore,
 * dashboard_state/yt_settings, field "vault". That document can be read without a login and this
 * repository is public, so the keys are encrypted here first (AES-GCM, key made from the owner's
 * password with PBKDF2). Firestore only ever holds the locked text. A new browser asks for the
 * password once; after that the keys sit in localStorage, where the pages already look for them.
 * Never write a key or the password into Firestore unlocked, or into this repository. */
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getFirestore, doc, setDoc, getDocFromServer, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

const app = getApps().length ? getApps()[0] : initializeApp({
  apiKey: "AIzaSyCIgzSbpAQ1H5QUgKVqkR07xrIYygLFiLc",
  authDomain: "earn-money-1b3e7.firebaseapp.com",
  projectId: "earn-money-1b3e7",
  storageBucket: "earn-money-1b3e7.firebasestorage.app",
  messagingSenderId: "903120060906",
  appId: "1:903120060906:web:06f5faa873a0b6118ab293"
});
const REF = doc(getFirestore(app), "dashboard_state", "yt_settings");

// name in the vault → name in localStorage (the names the pages already use)
const FIELDS = {
  ytApiKey: "yt_api_key", geminiApiKey: "gemini_api_key",
  r2Endpoint: "vss_r2_ep", r2Bucket: "vss_r2_bucket", r2AccessKey: "vss_r2_ak", r2SecretKey: "vss_r2_sk"
};
const ITER = 1000000, MIN = 10;

const ls = {
  get: k => { try { return (localStorage.getItem(k) || "").trim(); } catch { return ""; } },
  set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {} }
};
const b64 = u => { let s = ""; new Uint8Array(u).forEach(b => { s += String.fromCharCode(b); }); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const slow = (p, ms = 15000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("No connection to Firebase")), ms))]);

let state = "loading";            // loading | none (no vault yet) | locked | open
let box = null;                   // the locked text from Firestore, parsed
let opened = null;                // { salt, raw } that opens it, kept in this browser
let data = {};
let tellReady;
const ready = new Promise(r => { tellReady = r; });

const parse = d => { try { const v = JSON.parse(d.vault || ""); return v && v.salt && v.iv && v.data ? v : null; } catch { return null; } };
const localKeys = () => Object.fromEntries(Object.entries(FIELDS).map(([f, k]) => [f, ls.get(k)]).filter(([, v]) => v));

async function derive(password, salt) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password.normalize("NFKC").trim()), "PBKDF2", false, ["deriveBits"]);
  return b64(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: unb64(salt), iterations: ITER }, base, 256));
}
const aes = raw => crypto.subtle.importKey("raw", unb64(raw), "AES-GCM", false, ["encrypt", "decrypt"]);
async function lock(obj, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const out = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aes(key.raw), new TextEncoder().encode(JSON.stringify(obj)));
  return { v: 1, salt: key.salt, iv: b64(iv), data: b64(out) };
}
async function unlock(v, key) {
  const out = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(v.iv) }, await aes(key.raw), unb64(v.data));
  return JSON.parse(new TextDecoder().decode(out));
}

function toLocal(obj) {
  let changed = false;
  Object.entries(FIELDS).forEach(([f, k]) => {
    if (typeof obj[f] === "string" && ls.get(k) !== obj[f].trim()) { ls.set(k, obj[f].trim()); changed = true; }
  });
  return changed;
}
function setState(s) { state = s; if (s !== "loading") tellReady(s); }
function announce() { window.dispatchEvent(new Event("vault-changed")); window.dispatchEvent(new Event("yt-key-changed")); }

async function openWith(v, key) {
  const obj = await unlock(v, key);         // throws when the password is wrong
  box = v; opened = key; data = obj;
  ls.set("vault_key", JSON.stringify(key));
  toLocal(obj); setState("open"); announce();
  // keys that so far only this browser knew go into the vault too
  const extra = Object.fromEntries(Object.entries(localKeys()).filter(([f]) => data[f] === undefined));
  if (Object.keys(extra).length) save(extra).catch(() => {});
}

async function serverBox() {
  const snap = await slow(getDocFromServer(REF));
  return snap.exists() ? parse(snap.data()) : null;
}

let queue = Promise.resolve();
function save(patch) {
  const job = queue.then(async () => {
    const now = await serverBox();
    const old = now ? await unlock(now, opened) : data;
    const next = { ...old, ...patch }, v = await lock(next, opened);
    await slow(setDoc(REF, { vault: JSON.stringify(v), updatedAt: serverTimestamp() }, { merge: true }));
    box = v; data = next; toLocal(next); announce();
  });
  queue = job.catch(() => {});
  return job;
}

async function create(password, replace) {
  if (!replace && await serverBox()) throw new Error("A password is already set. Reload the page and type it.");
  const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
  const key = { salt, raw: await derive(password, salt) };
  const v = await lock(localKeys(), key), before = opened;
  opened = key;
  try {
    await slow(setDoc(REF, { vault: JSON.stringify(v), updatedAt: serverTimestamp() }, { merge: true }));
    const back = await serverBox();
    if (!back) throw new Error("Firebase did not keep it. Nothing was changed.");
    await openWith(back, key);
  } catch (err) { opened = before; throw err; }
  // only after the locked copy was read back and opened: take the old unlocked copies away
  await slow(setDoc(REF, { ytApiKey: "", geminiApiKey: "", ytKeyCleared: true, geminiKeyCleared: true }, { merge: true }));
}

// ---------- the password box ----------
const css = `.vlt{position:fixed;inset:0;z-index:400;background:rgba(22, 24, 29,.55);display:flex;align-items:center;justify-content:center;padding:18px}
.vlt form{width:100%;max-width:400px;max-height:90vh;overflow-y:auto;background:#fff;color:#16181D;border-radius:20px;padding:20px 18px 18px;margin:0}
.vlt strong{display:block;font-size:17px;line-height:1.5}.vlt p{margin:6px 0 14px;font-size:14px;line-height:1.55;color:#676C76}
.vlt input[type=password],.vlt input[type=text]{width:100%;box-sizing:border-box;min-height:48px;font:inherit;font-size:16px;padding:0 14px;border:1px solid #E1E4E8;border-radius:12px;background:#fff;color:inherit;margin-bottom:9px}
.vlt label{display:flex;gap:8px;align-items:center;font-size:13.5px;color:#676C76;margin:2px 0 6px}.vlt .m{min-height:20px;font-size:13px;color:#16181D;margin:2px 0 8px}
.vlt button{width:100%;min-height:48px;border-radius:12px;font:inherit;font-weight:600;border:1px solid #E1E4E8;background:#fff;color:#16181D;margin-top:8px}.vlt button.p{background:#16181D;border-color:#16181D;color:#fff}.vlt button.q{border:0;min-height:36px;font-size:13px;font-weight:500;color:#676C76}.vlt button:disabled{opacity:.6}`;
let showing = null;
function prompt(forceNew = false) {
  if (showing) return showing;
  showing = new Promise(resolve => {
    if (!document.getElementById("vltCss")) document.head.insertAdjacentHTML("beforeend", `<style id="vltCss">${css}</style>`);
    let fresh = forceNew || state === "none", replace = forceNew;
    const el = document.createElement("div"); el.className = "vlt";
    document.body.appendChild(el);
    const done = ok => { el.remove(); showing = null; resolve(ok); };
    const draw = () => {
      el.innerHTML = `<form role="dialog" aria-modal="true"><strong>${fresh ? "Choose one password" : "Type your password"}</strong>
        <p>${fresh ? "Your keys are locked with it and saved in Firebase. On a new browser, or after clearing data, you type only this password." : "Your saved keys come back to this browser."}</p>
        <input type="text" name="username" value="dashboard" autocomplete="username" hidden>
        <input type="password" id="vltPw" autocomplete="${fresh ? "new-password" : "current-password"}" placeholder="${fresh ? `At least ${MIN} letters` : "Password"}">
        ${fresh ? '<input type="password" id="vltPw2" autocomplete="new-password" placeholder="Same password again">' : ""}
        <label><input type="checkbox" id="vltSee"> Show password</label><div class="m" id="vltMsg" role="status"></div>
        <button type="submit" class="p">${fresh ? "Lock and save" : "Open"}</button><button type="button" id="vltLater">Later</button>
        ${fresh ? "" : '<button type="button" class="q" id="vltForgot">Forgot password</button>'}</form>`;
      const q = s => el.querySelector(s), msg = t => { q("#vltMsg").textContent = t; };
      q("#vltSee").onchange = e => el.querySelectorAll("#vltPw,#vltPw2").forEach(i => { i.type = e.target.checked ? "text" : "password"; });
      q("#vltLater").onclick = () => { try { sessionStorage.setItem("vault_later", "1"); } catch {} done(false); };
      if (!fresh) {
        let sure = false;
        q("#vltForgot").onclick = () => {
          if (!sure) { sure = true; q("#vltForgot").textContent = "Yes, start again with a new password"; return msg("The locked keys cannot be opened without it. Keys still in this browser are kept, others must be entered again."); }
          fresh = true; replace = true; draw();
        };
      }
      q("form").onsubmit = async e => {
        e.preventDefault();
        const pw = q("#vltPw").value, clean = pw.normalize("NFKC").trim(), btn = q("button.p");
        if (fresh && ([...clean].length < MIN || /^\d+$/.test(clean))) return msg(`At least ${MIN} characters, not only numbers. Three or four words are easy to remember.`);
        if (fresh && pw !== q("#vltPw2").value) return msg("The two passwords are not the same");
        if (!clean) return msg("Type the password");
        btn.disabled = true; btn.textContent = "Please wait…"; msg("");
        try {
          if (fresh) await create(pw, replace);
          else {
            const v = await serverBox(); if (!v) throw new Error("Nothing is saved in Firebase yet");
            const key = { salt: v.salt, raw: await derive(pw, v.salt) };
            try { await openWith(v, key); } catch { throw new Error("Wrong password"); }
          }
          done(true);
        } catch (err) { msg(err.message || String(err)); btn.disabled = false; btn.textContent = fresh ? "Lock and save" : "Open"; }
      };
      q("#vltPw").focus({ preventScroll: true });
    };
    draw();
  });
  return showing;
}

const later = () => { try { return sessionStorage.getItem("vault_later") === "1"; } catch { return false; } };
window.VAULT = {
  ready, prompt, later,
  state: () => state,
  // saves in this browser at once and, locked, in Firebase. false = the person chose Later (this browser only)
  async set(patch) {
    toLocal(patch); announce();
    await slow(ready);
    if (state !== "open" && !await prompt()) return false;
    await save(patch);
    return true;
  }
};
window.dispatchEvent(new Event("vault-loaded"));

onSnapshot(REF, async snap => {
  if (!snap.exists() && snap.metadata.fromCache) return;       // offline: says nothing about what is saved
  const d = snap.exists() ? snap.data() : {}, v = parse(d);
  if (v) {
    if (state === "open" && box && v.data === box.data) return;
    let key = opened; if (!key) { try { key = JSON.parse(ls.get("vault_key") || "null"); } catch {} }
    if (key && key.salt === v.salt) { try { return await openWith(v, key); } catch {} }
    box = v; opened = null; setState("locked"); announce();
    if (!later()) prompt();
    return;
  }
  // no vault yet: the old unlocked keys go on working until a password is chosen
  const legacy = !!(d.ytApiKey || d.geminiApiKey);
  toLocal({ ...(d.ytApiKey ? { ytApiKey: d.ytApiKey } : {}), ...(d.geminiApiKey ? { geminiApiKey: d.geminiApiKey } : {}) });
  setState("none"); announce();
  if ((legacy || Object.keys(localKeys()).length) && !later()) prompt();
}, () => {});
