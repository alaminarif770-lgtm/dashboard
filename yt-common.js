/* Shared helpers for the YouTube tools (yt-*.html).
 * The YouTube API key is NEVER stored in this repo. It lives only in the
 * visitor's own browser (localStorage key "yt_api_key"). */
(function () {
  "use strict";
  const KEY_NAME = "yt_api_key";
  const T = {};
  const $ = (id) => document.getElementById(id);
  T.$ = $;

  /* ---------- small utils ---------- */
  T.escapeHtml = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

  T.sanitizeFilename = (name, max = 60) =>
    String(name || "").replace(/[\\/*?:"<>|\r\n]/g, "").trim().slice(0, max) || "file";

  T.fmtNum = (n) => (n == null || n === "" || isNaN(n) ? "—" : Number(n).toLocaleString("en-US"));

  T.fmtDate = (iso) => {
    if (!iso) return "—";
    const d = new Date(iso);
    return isNaN(d) ? "—" : d.toISOString().slice(0, 10);
  };

  T.parseISO8601Duration = (iso) => {
    if (!iso) return 0;
    const m = iso.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
    if (!m) return 0;
    return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0);
  };

  T.formatDuration = (sec) => {
    sec = Math.max(0, Math.round(sec || 0));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const p = (x) => String(x).padStart(2, "0");
    return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
  };

  T.median = (arr) => {
    if (!arr.length) return 0;
    const a = [...arr].sort((x, y) => x - y);
    const mid = Math.floor(a.length / 2);
    return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
  };

  /* ---------- status / progress ---------- */
  T.showStatus = (msg, type = "info") => {
    const b = $("statusBox");
    if (!b) return;
    b.textContent = msg;
    b.className = "status " + type;
  };
  T.setProgress = (pct) => {
    const w = $("progressWrap");
    const b = $("progressBar");
    if (!w || !b) return;
    if (pct == null) { w.style.display = "none"; return; }
    w.style.display = "block";
    b.style.width = pct + "%";
  };

  /* ---------- downloads / clipboard ---------- */
  T.downloadBlob = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  T.downloadText = (text, filename, mime = "text/plain", bom = true) => {
    const parts = bom ? ["\uFEFF", text] : [text];
    T.downloadBlob(new Blob(parts, { type: mime + ";charset=utf-8" }), filename);
  };

  T.copyText = async (text, btn) => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch (e) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { ok = document.execCommand("copy"); } catch (e2) {}
      ta.remove();
    }
    if (btn) {
      const old = btn.dataset.label || btn.textContent;
      btn.dataset.label = old;
      btn.textContent = ok ? "কপি হয়েছে ✓" : "কপি ব্যর্থ";
      setTimeout(() => { btn.textContent = old; }, 1400);
    }
    return ok;
  };

  /* ---------- API key (browser only) ----------
   * The key is entered ONCE in the dashboard's Settings (gear) and saved in this
   * browser's localStorage. Every YouTube tool reads it from there. */
  const KEY_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.3-9.3M16 7l3 3"/></svg>';
  const getKey = () => { try { return (localStorage.getItem(KEY_NAME) || "").trim(); } catch (e) { return ""; } };

  T.initKey = () => {
    const mount = $("keyBanner");
    if (!mount) return;
    const draw = () => {
      const k = getKey();
      if (k) {
        mount.className = "key-banner ok";
        mount.innerHTML = KEY_ICON + `<div class="kb-text">API Key সেভ করা আছে (••••${T.escapeHtml(k.slice(-4))})</div><a href="index.html?settings=key">পরিবর্তন</a>`;
      } else {
        mount.className = "key-banner";
        mount.innerHTML = KEY_ICON + `<div class="kb-text">YouTube API Key সেট করা নেই। ড্যাশবোর্ডের ⚙ সেটিংসে একবার দিলেই সব টুলে কাজ করবে।</div><a href="index.html?settings=key">Key দিন</a>`;
      }
    };
    draw();
    window.addEventListener("storage", draw);
    window.addEventListener("pageshow", draw);
  };

  T.readKey = () => {
    const k = getKey();
    if (!k) {
      T.showStatus("আগে ড্যাশবোর্ডের ⚙ সেটিংসে YouTube API Key সেভ করুন।", "error");
      const b = $("keyBanner");
      if (b && b.scrollIntoView) b.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    return k;
  };

  /* ---------- YouTube Data API ---------- */
  T.friendlyError = (e) => {
    const reason = e && e.errors && e.errors[0] && e.errors[0].reason;
    const msg = (e && e.message) || "";
    if (reason === "quotaExceeded" || reason === "rateLimitExceeded" || reason === "dailyLimitExceeded")
      return "আজকের YouTube API কোটা শেষ। কাল আবার চেষ্টা করুন (কোটা প্যাসিফিক সময় মধ্যরাতে রিসেট হয়) অথবা অন্য API Key দিন।";
    if (reason === "keyInvalid" || /API key not valid/i.test(msg))
      return "API Key সঠিক নয়। Key টি আবার কপি করে দিন।";
    if (reason === "accessNotConfigured" || /has not been used|is disabled/i.test(msg))
      return "এই API Key-র প্রজেক্টে YouTube Data API v3 চালু করা নেই। Google Cloud Console থেকে চালু করুন।";
    if (reason === "ipRefererBlocked" || /referer/i.test(msg))
      return "API Key-তে ওয়েবসাইট/রেফারার রিস্ট্রিকশন আছে। এই সাইটের ডোমেইন অনুমোদন করুন বা রিস্ট্রিকশন খুলুন।";
    return msg || "অজানা ত্রুটি";
  };

  T.api = async (endpoint, params, key) => {
    const q = new URLSearchParams();
    Object.keys(params).forEach((k) => {
      if (params[k] !== undefined && params[k] !== null && params[k] !== "") q.set(k, params[k]);
    });
    q.set("key", key);
    let res;
    try {
      res = await fetch(`https://www.googleapis.com/youtube/v3/${endpoint}?${q}`);
    } catch (e) {
      throw new Error("ইন্টারনেট সংযোগে সমস্যা হয়েছে। সংযোগ দেখে আবার চেষ্টা করুন।");
    }
    const data = await res.json().catch(() => ({}));
    if (data.error) {
      const err = new Error(T.friendlyError(data.error));
      err.reason = data.error.errors && data.error.errors[0] && data.error.errors[0].reason;
      throw err;
    }
    return data;
  };

  /* ---------- input parsing ---------- */
  T.parseChannelInput = (raw) => {
    let val = String(raw || "").trim();
    if (!val) return null;
    try {
      if (val.includes("youtube.com/") || val.includes("youtu.be/")) {
        if (!/^https?:/i.test(val)) val = "https://" + val;
        const parts = new URL(val).pathname.split("/").filter(Boolean);
        for (const p of parts) {
          const d = decodeURIComponent(p);
          if (d.startsWith("@")) return { type: "handle", value: d };
        }
        const ci = parts.indexOf("channel");
        if (ci !== -1 && parts[ci + 1]) return { type: "id", value: parts[ci + 1] };
        if ((parts[0] === "c" || parts[0] === "user") && parts[1])
          return { type: "username", value: decodeURIComponent(parts[1]) };
        if (parts[0] && !["watch", "playlist", "shorts"].includes(parts[0]))
          return { type: "handle", value: "@" + decodeURIComponent(parts[0]) };
      }
    } catch (e) {}
    if (/^UC[\w-]{22}$/.test(val)) return { type: "id", value: val };
    return { type: "handle", value: val.startsWith("@") ? val : "@" + val };
  };

  const ID11 = /^[\w-]{11}$/;
  T.parseVideoId = (raw) => {
    const v = String(raw || "").trim();
    if (!v) return null;
    if (ID11.test(v)) return v;
    try {
      const u = new URL(/^https?:/i.test(v) ? v : "https://" + v);
      const host = u.hostname.replace(/^(www|m|music)\./, "");
      if (host === "youtu.be") {
        const id = u.pathname.split("/")[1];
        return ID11.test(id || "") ? id : null;
      }
      if (host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
        const p = u.searchParams.get("v");
        if (p && ID11.test(p)) return p;
        const m = u.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]{11})/);
        if (m) return m[1];
      }
    } catch (e) {}
    return null;
  };

  /* returns { ids: [unique valid ids], invalid: [strings that were not valid] } */
  T.parseVideoIds = (text) => {
    const ids = [];
    const invalid = [];
    String(text || "").split(/[\s,]+/).filter(Boolean).forEach((tok) => {
      const id = T.parseVideoId(tok);
      if (id) { if (!ids.includes(id)) ids.push(id); }
      else invalid.push(tok);
    });
    return { ids, invalid };
  };

  T.parsePlaylistId = (raw) => {
    const v = String(raw || "").trim();
    if (!v) return null;
    if (/^(PL|UU|FL|OL|LL|RD)[\w-]{10,}$/.test(v)) return v;
    try {
      const u = new URL(/^https?:/i.test(v) ? v : "https://" + v);
      const l = u.searchParams.get("list");
      if (l) return l;
    } catch (e) {}
    return null;
  };

  /* ---------- channel / videos ---------- */
  T.resolveChannel = async (parsed, key, part = "snippet,contentDetails") => {
    const params = { part };
    if (parsed.type === "id") params.id = parsed.value;
    else if (parsed.type === "username") params.forUsername = parsed.value;
    else params.forHandle = parsed.value;
    const d = await T.api("channels", params, key);
    if (!d.items || !d.items.length) throw new Error("চ্যানেল পাওয়া যায়নি! লিংক বা @Handle ঠিক আছে কিনা দেখুন।");
    return d.items[0];
  };

  T.pickThumbnails = (thumbs) => {
    const out = [];
    ["maxres", "standard", "high", "medium", "default"].forEach((q) => {
      if (thumbs && thumbs[q] && thumbs[q].url) out.push({ quality: q, url: thumbs[q].url });
    });
    return out;
  };

  T.normalizeVideo = (item) => {
    const sn = item.snippet || {};
    const st = item.statistics || {};
    const num = (x) => (x === undefined ? null : Number(x));
    return {
      id: item.id,
      url: "https://www.youtube.com/watch?v=" + item.id,
      title: sn.title || "untitled",
      description: sn.description || "",
      tags: sn.tags || [],
      publishedAt: sn.publishedAt || "",
      channelTitle: sn.channelTitle || "",
      channelId: sn.channelId || "",
      categoryId: sn.categoryId || "",
      durationSec: T.parseISO8601Duration(item.contentDetails && item.contentDetails.duration),
      views: num(st.viewCount),
      likes: num(st.likeCount),
      comments: num(st.commentCount),
      thumbOptions: T.pickThumbnails(sn.thumbnails),
    };
  };

  /* video details for any list of IDs (50 per request); returns Map id -> video */
  T.fetchVideoDetails = async (ids, key, onChunk) => {
    const map = new Map();
    for (let i = 0; i < ids.length; i += 50) {
      const chunk = ids.slice(i, i + 50);
      const d = await T.api("videos", { part: "snippet,contentDetails,statistics", id: chunk.join(","), maxResults: 50 }, key);
      (d.items || []).forEach((it) => map.set(it.id, T.normalizeVideo(it)));
      if (onChunk) onChunk(Math.min(i + 50, ids.length), ids.length);
    }
    return map;
  };

  /* walk a playlist, keep videos with duration >= minSeconds, stop at limit */
  T.collectVideos = async (playlistId, opts) => {
    const { key, limit = Infinity, minSeconds = 0, onProgress } = opts;
    const out = [];
    let token = "";
    while (out.length < limit) {
      const pl = await T.api("playlistItems", { part: "contentDetails", playlistId, maxResults: 50, pageToken: token }, key);
      const ids = (pl.items || []).map((it) => it.contentDetails && it.contentDetails.videoId).filter(Boolean);
      const details = await T.fetchVideoDetails(ids, key);
      for (const id of ids) {
        const v = details.get(id); // private / deleted videos have no details
        if (!v) continue;
        if (minSeconds > 0 && v.durationSec < minSeconds) continue;
        out.push(v);
        if (out.length >= limit) break;
      }
      if (onProgress) onProgress(out.length);
      token = pl.nextPageToken || "";
      if (!token) break;
    }
    return out;
  };

  /* videoType: "long_uulf" | "long_3min" | "all" */
  T.listChannelVideos = async (channel, opts) => {
    const { key, videoType, limit, onProgress } = opts;
    const uploadsId = channel.contentDetails.relatedPlaylists.uploads;
    if (videoType === "all")
      return T.collectVideos(uploadsId, { key, limit, minSeconds: 0, onProgress });
    // UULF = the channel's "long videos only" playlist (no Shorts)
    if (channel.id.startsWith("UC")) {
      try {
        return await T.collectVideos("UULF" + channel.id.slice(2), {
          key, limit, minSeconds: videoType === "long_3min" ? 181 : 61, onProgress,
        });
      } catch (e) {
        if (e.reason !== "playlistNotFound" && e.reason !== "notFound") throw e;
      }
    }
    return T.collectVideos(uploadsId, { key, limit, minSeconds: 181, onProgress });
  };

  /* ---------- thumbnails ---------- */
  T.fetchImageBlob = async (urls) => {
    for (const u of urls) {
      try {
        const r = await fetch(u);
        if (r.ok) return await r.blob();
      } catch (e) {}
    }
    throw new Error("ছবি ডাউনলোড করা যায়নি");
  };

  /* ---------- tables / CSV ---------- */
  T.renderVideoTable = (videos, mount, max = 300) => {
    const rows = videos.slice(0, max).map((v, i) =>
      `<tr><td class="num">${i + 1}</td>` +
      `<td><a href="${T.escapeHtml(v.url)}" target="_blank" rel="noopener">${T.escapeHtml(v.title)}</a></td>` +
      `<td>${T.fmtDate(v.publishedAt)}</td><td class="num">${T.formatDuration(v.durationSec)}</td>` +
      `<td class="num">${T.fmtNum(v.views)}</td><td class="num">${T.fmtNum(v.likes)}</td></tr>`).join("");
    mount.innerHTML =
      `<div class="tbl-wrap"><table><thead><tr><th class="num">#</th><th>টাইটেল</th><th>তারিখ</th>` +
      `<th class="num">সময়</th><th class="num">ভিউ</th><th class="num">লাইক</th></tr></thead><tbody>${rows}</tbody></table></div>` +
      (videos.length > max ? `<p class="hint">প্রথম ${max}টি দেখানো হচ্ছে। CSV/TXT-তে সবগুলো (${videos.length}টি) থাকবে।</p>` : "");
  };

  // stop spreadsheet apps from running a title like "=HYPERLINK(...)" as a formula
  const csvSafe = (s) => (/^[=+\-@\t\r]/.test(s) ? "'" + s : s);

  T.videosToCSV = (videos, { description = false, tags = false } = {}) => {
    const head = ["#", "Title", "URL", "Published", "Duration", "Views", "Likes", "Comments"];
    if (description) head.push("Description");
    if (tags) head.push("Tags");
    const rows = [head].concat(videos.map((v, i) => {
      const r = [i + 1, csvSafe(v.title), v.url, T.fmtDate(v.publishedAt), T.formatDuration(v.durationSec),
        v.views == null ? "" : v.views, v.likes == null ? "" : v.likes, v.comments == null ? "" : v.comments];
      if (description) r.push(csvSafe(v.description));
      if (tags) r.push(csvSafe((v.tags || []).join(", ")));
      return r;
    }));
    return rows.map((r) => r.map((c) => {
      const s = String(c == null ? "" : c);
      return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }).join(",")).join("\r\n");
  };

  window.YT_TOOLS = T;
})();
