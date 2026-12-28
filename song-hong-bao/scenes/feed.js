import { mountScene, unmountScene, updateScene, renderScene, tapAt, cancelTouches, isSceneReady } from '../hongbao.js';

const TAP_SLOP = 22;
const TAP_TIME = 750;

// Feed 只认独立单击：按下到抬起不移动、不超时才算一次
export function createScene() {
  let app = null;
  let press = null;

  return {
    mount(hostApp) { app = hostApp; press = null; mountScene(app, false); },
    unmount() { app = null; press = null; unmountScene(); },
    onLayout() { press = null; },
    cancelPress() { press = null; cancelTouches(); },
    isReady() { return isSceneReady(); },
    update(dt) { return updateScene(dt); },
    onPointer(type, p, e) {
      if (!app || !app.box) return;
      if (type === 'pointerdown') {
        press = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp };
        return;
      }
      if (!press || e.pointerId !== press.id) return;
      const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y) > TAP_SLOP;
      if (type === 'pointerup' && !moved && e.timeStamp - press.time <= TAP_TIME) {
        tapAt(p);
        app.invalidate();
      }
      if (type === 'pointerup' || type === 'pointercancel' || moved) press = null;
    },
    render(ctx) {
      if (!app) return;
      renderScene(ctx);
    },
  };
}
