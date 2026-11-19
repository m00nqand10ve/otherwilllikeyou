(function () {
  "use strict";

  const prefix = "our-story-chapter-replay:";
  const activeKey = prefix + "active";
  const url = new URL(location.href);
  const startsReplay = /^[1-4]$/.test(url.searchParams.get("chapterReplay") || "");
  let replay = startsReplay;

  try {
    if (startsReplay) {
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const key = sessionStorage.key(i);
        if (key.startsWith(prefix)) sessionStorage.removeItem(key);
      }
      sessionStorage.setItem(activeKey, "1");
    }
    replay = replay || sessionStorage.getItem(activeKey) === "1";
  } catch { /* Replay never falls back to the main save. */ }

  if (startsReplay) {
    url.searchParams.delete("chapterReplay");
    history.replaceState(history.state, "", url.href);
  }

  window.StorySave = {
    getItem(key) {
      return replay ? sessionStorage.getItem(prefix + key) : localStorage.getItem(key);
    },
    setItem(key, value) {
      if (replay) sessionStorage.setItem(prefix + key, value);
      else localStorage.setItem(key, value);
    },
    removeItem(key) {
      if (replay) sessionStorage.removeItem(prefix + key);
      else localStorage.removeItem(key);
    },
    leaveReplay() {
      try { sessionStorage.removeItem(activeKey); } catch { /* Storage is unavailable. */ }
    }
  };
})();
