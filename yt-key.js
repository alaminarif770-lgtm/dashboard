/* YouTube API key for every yt-*.html tool. The key comes from the shared vault (see vault.js):
 * entered once in the dashboard's Settings, locked in Firestore, cached in localStorage. */
import "./vault.js";

const readCache = () => { try { return (localStorage.getItem("yt_api_key") || "").trim(); } catch (e) { return ""; } };

window.YT_KEY = {
  get: readCache,
  // cached key if we have one, otherwise wait for the vault (max 6 s) and ask for the password if it is locked
  ensure: async () => {
    if (readCache()) return readCache();
    const state = await Promise.race([window.VAULT.ready, new Promise((r) => setTimeout(() => r("offline"), 6000))]);
    if (state === "locked" && window.VAULT.state() === "locked" && !window.VAULT.later()) await window.VAULT.prompt();
    return readCache();
  }
};
