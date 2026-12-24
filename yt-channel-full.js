/* yt-channel-full.html: every public detail of a channel and of each of its videos. */
(function () {
  "use strict";
  const T = YT_TOOLS, $ = T.$, esc = T.escapeHtml;
  const PAGE = 20;
  let channel = null, videos = [], shown = 0, name = "channel";
  T.initKey();

  const uniq = (a) => [...new Set(a)];
  // \p{M} keeps Bengali vowel signs inside the hashtag
  const hashtags = (text) => uniq((String(text).match(/(?<![^\s(\[,।|])#[\p{L}\p{M}\p{N}_\u200c\u200d]+/gu) || []));
  const links = (text) => uniq(String(text).match(/https?:\/\/[^\s<>"')\]]+/g) || []);
  const chapters = (text) => String(text).split("\n").filter((l) => /^\s*[(\[]?(\d{1,2}:)?\d{1,2}:\d{2}\b/.test(l)).map((l) => l.trim());
  const keywords = (s) => (String(s || "").match(/"[^"]*"|\S+/g) || []).map((k) => k.replace(/^"|"$/g, "")).filter(Boolean);
  const topics = (t) => ((t && t.topicCategories) || []).map((u) => decodeURIComponent(u.split("/").pop()).replace(/_/g, " "));
  const csvCell = (v) => {
    let s = String(v == null ? "" : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };

  function channelData(c) {
    const sn = c.snippet || {}, br = (c.brandingSettings || {}), st = c.statistics || {};
    return {
      id: c.id, title: sn.title || "", handle: sn.customUrl || "", description: sn.description || "",
      url: "https://www.youtube.com/channel/" + c.id, country: sn.country || "", language: sn.defaultLanguage || "",
      createdAt: sn.publishedAt || "", keywords: keywords((br.channel || {}).keywords),
      hashtags: hashtags(sn.description || ""), links: links(sn.description || ""), topics: topics(c.topicDetails),
      subscribers: st.hiddenSubscriberCount ? null : st.subscriberCount, totalViews: st.viewCount, videoCount: st.videoCount,
      madeForKids: (c.status || {}).madeForKids, avatar: (T.pickThumbnails(sn.thumbnails)[0] || {}).url || "",
      banner: (br.image || {}).bannerExternalUrl || "",
    };
  }

  function videoData(it, cats) {
    const v = T.normalizeVideo(it), sn = it.snippet || {}, cd = it.contentDetails || {}, st = it.status || {}, rec = it.recordingDetails || {};
    return Object.assign(v, {
      hashtags: hashtags(v.title + "\n" + v.description), links: links(v.description), chapters: chapters(v.description),
      category: cats[v.categoryId] || v.categoryId, language: sn.defaultAudioLanguage || sn.defaultLanguage || "",
      definition: cd.definition || "", hasCaptions: cd.caption === "true", license: st.license || "",
      madeForKids: st.madeForKids, embeddable: st.embeddable, topics: topics(it.topicDetails),
      recordingDate: rec.recordingDate || "", thumbnail: (v.thumbOptions[0] || {}).url || "",
    });
  }

  async function fullVideos(ids, key) {
    const items = [];
    for (let i = 0; i < ids.length; i += 50) {
      const d = await T.api("videos", { part: "snippet,contentDetails,statistics,status,topicDetails,recordingDetails", id: ids.slice(i, i + 50).join(",") }, key);
      items.push(...(d.items || []));
      T.showStatus(`ভিডিওর বিস্তারিত আনা হচ্ছে... (${items.length}/${ids.length})`);
    }
    const cats = {};
    const catIds = uniq(items.map((i) => i.snippet.categoryId).filter(Boolean));
    if (catIds.length) {
      try { (await T.api("videoCategories", { part: "snippet", id: catIds.join(",") }, key)).items.forEach((c) => (cats[c.id] = c.snippet.title)); } catch (e) {}
    }
    const byId = new Map(items.map((i) => [i.id, videoData(i, cats)]));
    return ids.map((id) => byId.get(id)).filter(Boolean);
  }

  const copies = [];
  function block(label, text) {
    if (!text) return "";
    const i = copies.push(text) - 1;
    return `<div><div class="vi-block-head"><span>${esc(label)}</span><button class="btn btn-sm" data-copy="${i}">কপি</button></div><pre class="box">${esc(text)}</pre></div>`;
  }
  function chips(label, list) {
    if (!list.length) return `<div><div class="vi-block-head"><span>${esc(label)}</span></div><p class="empty">নেই</p></div>`;
    const i = copies.push(list.join(", ")) - 1;
    return `<div><div class="vi-block-head"><span>${esc(label)} (${list.length})</span><button class="btn btn-sm" data-copy="${i}">কপি</button></div><div class="chips">${list.map((t) => `<span class="chip">${esc(t)}</span>`).join("")}</div></div>`;
  }

  function renderChannel() {
    const c = channel;
    $("channelInfo").innerHTML =
      `<div class="ch-head"><img src="${esc(c.avatar)}" alt=""><div><h2>${esc(c.title)}</h2><p>${esc(c.handle)} • ${esc(c.id)}</p></div></div>` +
      `<div class="stats">${T.statTile(T.fmtNum(c.subscribers), "সাবস্ক্রাইবার")}${T.statTile(T.fmtNum(c.totalViews), "মোট ভিউ")}${T.statTile(T.fmtNum(c.videoCount), "ভিডিও")}${T.statTile(T.fmtDate(c.createdAt), "চ্যানেল খোলা")}${T.statTile(c.country || "—", "দেশ")}</div>` +
      block("টাইটেল", c.title) + block("ডেসক্রিপশন", c.description) + chips("চ্যানেল কিওয়ার্ড", c.keywords) +
      chips("হ্যাশট্যাগ", c.hashtags) + chips("লিংক", c.links) + chips("টপিক", c.topics) +
      `<div class="btn-row"><a class="btn btn-sm" href="${esc(c.avatar)}" target="_blank" rel="noopener">প্রোফাইল ছবি ↗</a>` +
      (c.banner ? `<a class="btn btn-sm" href="${esc(c.banner)}=w2560" target="_blank" rel="noopener">ব্যানার ↗</a>` : "") + "</div>";
    $("channelCard").classList.add("show");
  }

  function renderMore() {
    videos.slice(shown, shown + PAGE).forEach((v, n) => {
      const card = document.createElement("article");
      card.className = "vi-card";
      card.innerHTML =
        `<div class="vi-head">${v.thumbnail ? `<img src="${esc(v.thumbnail)}" alt="" loading="lazy">` : ""}<div class="vi-meta"><strong>${shown + n + 1}. ${esc(v.title)}</strong>` +
        `${T.fmtDate(v.publishedAt)} • ${T.formatDuration(v.durationSec)} • ${esc(v.category)}${v.language ? " • " + esc(v.language) : ""}<br>` +
        `ভিউ ${T.fmtNum(v.views)} • লাইক ${T.fmtNum(v.likes)} • কমেন্ট ${T.fmtNum(v.comments)}<br>` +
        `${esc(v.definition.toUpperCase())} • ক্যাপশন ${v.hasCaptions ? "আছে" : "আপলোড করা নেই"} • বাচ্চাদের জন্য: ${v.madeForKids ? "হ্যাঁ" : "না"}</div></div>` +
        `<div class="btn-row"><a class="btn btn-sm" href="${esc(v.url)}" target="_blank" rel="noopener">ভিডিও খুলুন ↗</a>` +
        v.thumbOptions.map((t) => `<a class="btn btn-sm" href="${esc(t.url)}" target="_blank" rel="noopener">থাম্বনেল ${esc(t.quality)}</a>`).join("") +
        `<a class="btn btn-primary btn-sm" href="yt-video-deep.html?v=${encodeURIComponent(v.id)}">ডিপ অ্যানালাইসিস</a></div>` +
        block("টাইটেল", v.title) + block("ডেসক্রিপশন", v.description) + chips("কিওয়ার্ড / ট্যাগ", v.tags) +
        chips("হ্যাশট্যাগ", v.hashtags) + block("চ্যাপ্টার", v.chapters.join("\n")) + chips("লিংক", v.links) + chips("টপিক", v.topics);
      $("results").appendChild(card);
    });
    shown = Math.min(shown + PAGE, videos.length);
    $("moreBtn").hidden = shown >= videos.length;
  }

  function frequency(field) {
    const m = new Map();
    videos.forEach((v) => v[field].forEach((t) => m.set(t, (m.get(t) || 0) + 1)));
    return [...m].sort((a, b) => b[1] - a[1]);
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-copy]");
    if (b) T.copyText(copies[+b.dataset.copy], b);
  });

  $("goBtn").addEventListener("click", async () => {
    const key = await T.readKey();
    if (!key) return;
    const parsed = T.parseChannelInput($("channelInput").value);
    if (!parsed) return T.showStatus("চ্যানেলের সঠিক লিংক বা @Handle দিন।", "error");
    $("goBtn").disabled = true;
    $("channelCard").classList.remove("show");
    $("toolbar").classList.remove("show");
    $("results").innerHTML = ""; videos = []; shown = 0; copies.length = 0;
    T.showStatus("চ্যানেল খোঁজা হচ্ছে...");
    try {
      const c = await T.resolveChannel(parsed, key, "snippet,contentDetails,statistics,brandingSettings,topicDetails,status");
      channel = channelData(c);
      name = T.sanitizeFilename(channel.title);
      renderChannel();
      const lv = $("limitSelect").value;
      const list = await T.listChannelVideos(c, {
        key, videoType: $("typeSelect").value, limit: lv === "all" ? Infinity : +lv,
        onProgress: (n) => T.showStatus(`ভিডিওর লিস্ট আনা হচ্ছে... (${n}টি)`),
      });
      if (!list.length) throw new Error("কোনো ভিডিও পাওয়া যায়নি।");
      videos = await fullVideos(list.map((v) => v.id), key);
      $("heading").textContent = `${videos.length}টি ভিডিও`;
      $("topTags").innerHTML = chips("সবচেয়ে বেশি ব্যবহৃত কিওয়ার্ড", frequency("tags").slice(0, 40).map(([t, n]) => `${t} (${n})`)) +
        chips("সবচেয়ে বেশি ব্যবহৃত হ্যাশট্যাগ", frequency("hashtags").slice(0, 40).map(([t, n]) => `${t} (${n})`));
      renderMore();
      $("toolbar").classList.add("show");
      T.showStatus(`${videos.length}টি ভিডিওর সব তথ্য পাওয়া গেছে।`, "success");
    } catch (e) {
      T.showStatus("ত্রুটি: " + e.message, "error");
    } finally {
      $("goBtn").disabled = false;
    }
  });

  $("moreBtn").addEventListener("click", renderMore);
  $("tagsBtn").addEventListener("click", (e) => T.copyText(frequency("tags").map((x) => x[0]).join(", "), e.currentTarget));
  $("hashBtn").addEventListener("click", (e) => T.copyText(frequency("hashtags").map((x) => x[0]).join(" "), e.currentTarget));
  $("jsonBtn").addEventListener("click", () => T.downloadText(allJSON(), `${name}_full.json`, "application/json", false));
  function allText() {
    const one = (o) => Object.entries(o).filter(([k]) => k !== "thumbOptions")
      .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(k === "chapters" ? "\n" : ", ") : v == null ? "" : v}`).join("\n");
    return ["CHANNEL\n" + one(channel), ...videos.map((v, i) => `VIDEO #${i + 1}\n` + one(v))].join("\n\n" + "=".repeat(50) + "\n\n");
  }
  // every field we have becomes a column
  function toCSV(list) {
    const cols = Object.keys(list[0]).filter((c) => c !== "thumbOptions");
    const rows = [cols].concat(list.map((o) => cols.map((c) => (Array.isArray(o[c]) ? o[c].join(", ") : o[c]))));
    return rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  }
  const allJSON = () => JSON.stringify({ channel, videos }, null, 2);
  $("txtBtn").addEventListener("click", () => T.downloadText(allText(), `${name}_full.txt`));
  $("csvBtn").addEventListener("click", () => T.downloadText(toCSV(videos), `${name}_full.csv`, "text/csv"));

  // results already produced by yt-video-deep.html in this browser
  function savedAnalyses() {
    return new Promise((res) => {
      try {
        const open = indexedDB.open("yt_deep", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("videos", { keyPath: "id" });
        open.onerror = () => res([]);
        open.onsuccess = () => {
          const q = open.result.transaction("videos").objectStore("videos").getAll();
          q.onsuccess = () => res(q.result);
          q.onerror = () => res([]);
        };
      } catch (e) { res([]); }
    });
  }

  $("allBtn").addEventListener("click", async () => {
    if (typeof JSZip === "undefined") return T.showStatus("JSZip লোড হয়নি। পেজ রিলোড দিন।", "error");
    $("allBtn").disabled = true;
    try {
      const zip = new JSZip(), bom = "\uFEFF";
      zip.file("channel.csv", bom + toCSV([channel]));
      zip.file("videos.csv", bom + toCSV(videos));
      zip.file("all_details.txt", bom + allText());
      zip.file("all_data.json", allJSON());
      const image = async (path, urls) => {
        try { zip.file(path, await T.fetchImageBlob(urls)); return true; } catch (e) { return false; }
      };
      if (channel.avatar) await image("channel_avatar.jpg", [channel.avatar]);
      if (channel.banner) await image("channel_banner.jpg", [channel.banner + "=w2560", channel.banner]);
      const saved = new Map((await savedAnalyses()).map((r) => [r.id, r]));
      let failed = 0, deep = 0;
      for (const [i, v] of videos.entries()) {
        const base = `${i + 1}_${T.sanitizeFilename(v.title)}_${v.id}`;
        if (!(await image(`thumbnails/${base}.jpg`, v.thumbOptions.map((t) => t.url)))) failed++;
        const rec = saved.get(v.id);
        const parts = Object.entries((rec && rec.parts) || {}).filter(([k]) => k !== "details");
        if (parts.length) deep++;
        parts.forEach(([k, text]) => zip.file(`analysis/${base}/${k}.txt`, bom + text));
        T.showStatus(`ZIP তৈরি হচ্ছে... ${i + 1}/${videos.length}`);
      }
      T.downloadBlob(await zip.generateAsync({ type: "blob" }), `${name}_complete.zip`);
      T.showStatus(`ডাউনলোড শুরু হয়েছে: ${videos.length}টি ভিডিওর তথ্য।\nস্ক্রিপ্ট/অ্যানালাইসিস আছে ${deep}টি ভিডিওর।` + (failed ? `\n${failed}টি থাম্বনেল আনা যায়নি।` : ""), "success");
    } catch (e) {
      T.showStatus("ZIP বানানো যায়নি: " + e.message, "error");
    } finally {
      $("allBtn").disabled = false;
    }
  });
  $("zipBtn").addEventListener("click", async () => {
    if (typeof JSZip === "undefined") return T.showStatus("JSZip লোড হয়নি। পেজ রিলোড দিন।", "error");
    $("zipBtn").disabled = true;
    const zip = new JSZip();
    let done = 0, failed = 0;
    for (const [i, v] of videos.entries()) {
      try { zip.file(`${i + 1}_${T.sanitizeFilename(v.title)}.jpg`, await T.fetchImageBlob(v.thumbOptions.map((t) => t.url))); } catch (e) { failed++; }
      T.showStatus(`থাম্বনেল আনা হচ্ছে... ${++done}/${videos.length}`);
    }
    T.downloadBlob(await zip.generateAsync({ type: "blob" }), `${name}_thumbnails.zip`);
    T.showStatus(`ZIP তৈরি হয়েছে।` + (failed ? ` ${failed}টি আনা যায়নি।` : ""), "success");
    $("zipBtn").disabled = false;
  });
  $("deepAllBtn").addEventListener("click", () => {
    try { localStorage.setItem("yt_deep_queue", JSON.stringify(videos.map((v) => v.url))); }
    catch (e) { return T.showStatus("লিস্ট পাঠানো যায়নি।", "error"); }
    location.href = "yt-video-deep.html?queue=1";
  });
})();
