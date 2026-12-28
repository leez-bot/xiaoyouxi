// 本地试玩用的 dy 替身。官方 CLI 登录后执行 check 时，会换成 CLI 自带的正式 SDK。
(function () {
  const listeners = [];
  let scene = new URLSearchParams(location.search).get('scene') === 'detail' ? 'detail' : 'feed';

  function emit(type) {
    const state = { visible: !document.hidden, scene: scene, type: type };
    listeners.forEach(function (fn) { fn(state); });
  }

  const dy = {
    deferFeedReady: function () {
      let called = false;
      return function () { called = true; };
    },
    getSafeArea: function () { return null; },
    onSafeAreaChange: function () {},
    onLifecycleChange: function (fn) {
      listeners.push(fn);
      fn({ visible: !document.hidden, scene: scene, type: 'init' });
    },
    loadArchive: async function () {
      const archive = localStorage.getItem('song-hong-bao-archive');
      if (!archive) return { ok: true, exist: false };
      return { ok: true, exist: true, archive: archive };
    },
    saveArchive: async function (text) {
      localStorage.setItem('song-hong-bao-archive', text);
      return { ok: true };
    },
    // 本地没有宿主详情页，直接切场景；按 Esc 回 Feed
    enterDetail: function (options) {
      scene = 'detail';
      emit('scene');
      if (options && options.success) options.success({});
      if (options && options.complete) options.complete();
    },
    vibrateShort: function () {},
    setPreferredFramesPerSecond: function () {},
  };

  document.addEventListener('visibilitychange', function () {
    emit(document.hidden ? 'hide' : 'show');
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && scene === 'detail') {
      scene = 'feed';
      emit('scene');
    }
  });

  window.dy = dy;
  window.__craftSetScene = function (next) {
    scene = next === 'detail' ? 'detail' : 'feed';
    emit('scene');
  };
})();
