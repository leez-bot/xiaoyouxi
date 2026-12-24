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
      const archive = localStorage.getItem('fang-bian-pao-archive');
      if (!archive) return { ok: true, exist: false };
      return { ok: true, exist: true, archive: archive };
    },
    saveArchive: async function (text) {
      localStorage.setItem('fang-bian-pao-archive', text);
      return { ok: true };
    },
    vibrateShort: function () {},
    setPreferredFramesPerSecond: function () {},
  };

  document.addEventListener('visibilitychange', function () {
    emit(document.hidden ? 'hide' : 'show');
  });

  window.dy = dy;
  window.__craftSetScene = function (next) {
    scene = next === 'detail' ? 'detail' : 'feed';
    emit('scene');
  };
})();
