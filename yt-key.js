/* Shared YouTube API key for every yt-*.html tool.
 *
 * The key is entered once in the dashboard's Settings (gear). It is stored in
 * Firestore (dashboard_state/yt_settings) so it follows you to every browser and
 * device, and cached in localStorage so pages work instantly / offline.
 * It is never written into this repository. */
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getFirestore, doc, getDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCIgzSbpAQ1H5QUgKVqkR07xrIYygLFiLc",
  authDomain: "earn-money-1b3e7.firebaseapp.com",
  projectId: "earn-money-1b3e7",
  storageBucket: "earn-money-1b3e7.firebasestorage.app",
  messagingSenderId: "903120060906",
  appId: "1:903120060906:web:06f5faa873a0b6118ab293"
};

const CACHE = "yt_api_key";
const readCache = () => { try { return (localStorage.getItem(CACHE) || "").trim(); } catch (e) { return ""; } };
const writeCache = (k) => { try { k ? localStorage.setItem(CACHE, k) : localStorage.removeItem(CACHE); } catch (e) {} };

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const ref = doc(getFirestore(app), "dashboard_state", "yt_settings");

window.YT_KEY = {
  get: readCache,
  // cached key if we have one, otherwise ask the cloud once (max 6 s)
  ensure: async () => {
    const c = readCache();
    if (c) return c;
    try {
      const snap = await Promise.race([getDoc(ref), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 6000))]);
      const k = snap.exists() ? String(snap.data().ytApiKey || "").trim() : "";
      if (k) writeCache(k);
      return k;
    } catch (e) { return ""; }
  }
};

onSnapshot(ref, (snap) => {
  if (!snap.exists()) return;
  const d = snap.data();
  // Gemini key (video deep analysis) lives in the same document
  try {
    if (d.geminiApiKey) localStorage.setItem("gemini_api_key", String(d.geminiApiKey).trim());
    else if (d.geminiKeyCleared === true) localStorage.removeItem("gemini_api_key");
  } catch (e) {}
  const k = String(d.ytApiKey || "").trim();
  if (k) writeCache(k);
  else if (d.ytKeyCleared === true) writeCache("");
  window.dispatchEvent(new Event("yt-key-changed"));
}, () => {});
