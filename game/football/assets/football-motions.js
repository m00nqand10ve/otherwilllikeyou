/* The match owns movement and ball physics. These clips only pose the skeleton. */
window.createFootballMotions = function (THREE, asset = window.FootballMotions,
                                               Loader = THREE.GLTFLoader) {
  const loader = new Loader();
  const cache = new Map();

  function parse(encoded) {
    return new Promise((resolve, reject) => {
      const bytes = Uint8Array.from(atob(encoded), value => value.charCodeAt(0));
      loader.parse(bytes.buffer, "", resolve, reject);
    });
  }

  function loadFor(id) {
    if (!cache.has(id)) {
      const model = window.FootballAssets?.[id];
      const motion = asset.players[id];
      if (!model || !motion) return Promise.reject(new Error("缺少角色模型或足球动作"));
      // Each character needs its own scene and mixer. Share only the clip library.
      cache.set(id, parse(motion).then(result => result.animations).catch(error => {
        cache.delete(id);
        throw error;
      }));
    }
    return Promise.all([parse(window.FootballAssets[id]), cache.get(id)]).then(([model, clips]) => ({
      scene: model.scene,
      clips: Object.fromEntries(clips.map(clip => [clip.name, clip])),
    }));
  }

  return {loadFor, timing: asset.clips};
};
