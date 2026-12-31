// Runs before the splash is painted. Never load the account or a photograph here.
(() => {
  const root = document.documentElement;
  let glass = root.hasAttribute("data-aurora-preview");
  try {
    if (localStorage.getItem("calix.reduce-motion") === "true" ||
        localStorage.getItem("calix-performance") === "low") {
      root.setAttribute("data-reduce-motion", "");
    }
    const saved = localStorage.getItem("calix-aurora-glass-v1");
    if (saved && saved.length <= 680000) glass = JSON.parse(saved)?.enabled === true;
  } catch {
    // Restricted storage should still produce a usable first frame.
  }
  if (!glass) return;
  root.setAttribute("data-calix-boot", "prism");
  if (document.hidden) return;
  // Run before the deferred workspace bundle. An empty installation plays
  // the packaged resource directly. Never guess a user's volume on I/O failure.
  const key = "calix-startup-audio";
  let stored;
  try { stored = localStorage.getItem(key); } catch { return; }
  const preference = !stored ? Promise.resolve({ enabled: true, volume: .5, choice: "calix" })
    : new Promise(resolve => {
        const open = indexedDB.open(key, 1);
        open.onerror = open.onblocked = () => resolve(null);
        open.onupgradeneeded = () => open.transaction.abort();
        open.onsuccess = () => {
          const db = open.result;
          try {
            const item = db.transaction("tone").objectStore("tone").get("active");
            item.onsuccess = () => resolve(item.result);
            item.onerror = () => resolve(null);
          } catch { resolve(null); }
          finally { db.close(); }
        };
      }).catch(() => null);

  // The first pink frame follows the decoder's "playing" event. Loading,
  // an unsupported format or an autoplay refusal must never block the app.
  const controller = new AbortController();
  const options = { signal: controller.signal };
  let player, objectURL, finishTimer;
  root.setAttribute("data-cue-pending", "");
  const reveal = () => root.removeAttribute("data-cue-pending");
  const guard = window.setTimeout(reveal, 375);
  function finish() {
    if (controller.signal.aborted) return;
    controller.abort();
    clearTimeout(guard);
    clearTimeout(finishTimer);
    reveal();
    if (player) {
      player.pause();
      player.removeAttribute("src");
      player.load();
    }
    if (objectURL) URL.revokeObjectURL(objectURL);
  }
  document.addEventListener("visibilitychange", finish, options);
  window.addEventListener("pagehide", finish, options);
  window.addEventListener("calix:stop-startup-sound", finish, options);
  window.addEventListener("calix:ui-error", finish, options);
  finishTimer = window.setTimeout(finish, 3500);
  document.addEventListener("readystatechange", () => {
    void preference.then(value => {
      player = document.getElementById("calix-chime");
      if (controller.signal.aborted || !player || !value || document.hidden ||
          value.enabled !== true || !Number.isFinite(value.volume) || value.volume <= 0 || value.volume > 1)
        return finish();
      if (value.choice === "file") {
        const clip = value.file?.clip;
        if (!(clip instanceof Blob) || !clip.type.startsWith("audio/") ||
            !clip.size || clip.size > 10485760) return finish();
        objectURL = URL.createObjectURL(clip);
        player.src = objectURL;
      } else if (value.choice === "classic") player.src = "/assets/sound/logon.mp3";
      else if (value.choice !== "calix") return finish();
      player.volume = value.volume;
      player.addEventListener("ended", finish, options);
      player.addEventListener("error", finish, options);
      player.addEventListener("playing", () => {
        clearTimeout(finishTimer);
        finishTimer = window.setTimeout(finish, 11000);
        clearTimeout(guard);
        reveal();
      }, {...options, once:true});
      return player.play();
    }).catch(finish);
  }, {...options, once:true});
})();
