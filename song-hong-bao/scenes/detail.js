import { mountScene, unmountScene, updateScene, renderScene, detailPointer, cancelTouches, isSceneReady } from '../hongbao.js';

// 详情：右手在红包上往上滑 = 推，把红包拖进兜 = 收，按住兜 = 撑兜；点按照样能玩完。画面上的时机条会写出当前该推还是该收。
export function createScene() {
  let app = null;

  return {
    mount(hostApp) { app = hostApp; mountScene(app, true); },
    unmount() { app = null; unmountScene(); },
    onLayout() { cancelTouches(); },
    cancelPress() { cancelTouches(); },
    isReady() { return isSceneReady(); },
    update(dt) { return updateScene(dt); },
    onPointer(type, p, e) {
      if (!app || !app.box) return;
      detailPointer(type, p, e);
      app.invalidate();
    },
    render(ctx) {
      if (!app) return;
      renderScene(ctx);
    },
  };
}
