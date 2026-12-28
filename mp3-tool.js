/* The MP3 maker (lame.min.js, kept in this folder). It is fetched as soon as the page is open; if the net is slow or drops,
   pressing the button fetches it again: this folder first, then two copies elsewhere. 28 Dec 2026: before, one lost request meant "did not load" until the page was reloaded. */
(() => {
  const FROM = ["lame.min.js", "https://cdn.jsdelivr.net/npm/lamejs@1.2.0/lame.min.js", "https://cdnjs.cloudflare.com/ajax/libs/lamejs/1.2.0/lame.min.js"];
  const ready = () => typeof window.lamejs !== "undefined" && !!window.lamejs.Mp3Encoder;
  const one = src => new Promise(done => {
    const s = document.createElement("script"); const end = () => { clearTimeout(t); done(ready()); };
    const t = setTimeout(end, 60000); s.async = true; s.onload = end; s.onerror = end; s.src = src; document.head.appendChild(s);
  });
  let busy = null;
  window.getMp3Tool = () => {
    if (ready()) return Promise.resolve(true);
    if (!busy) busy = (async () => { for (const src of [...FROM, FROM[0]]) if (await one(src)) return true; return false; })().finally(() => { busy = null; });
    return busy;
  };
  window.MP3_TOOL_FAILED = "The internet is too slow right now. Your audio is safe. Press the button again.";
  window.getMp3Tool();
  window.addEventListener("online", () => window.getMp3Tool());
})();
