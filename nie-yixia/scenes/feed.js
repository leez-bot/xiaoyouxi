import { game, tick, layout, onFeedTap, drawScene } from '../squish.js';

const TAP_SLOP = 22;
const TAP_TIME = 750;

export function createScene() {
  let app = null;
  let press = null;

  return {
    mount(hostApp) { app = hostApp; press = null; },
    unmount() { app = null; press = null; },
    onLayout() { press = null; },
    cancelPress() { press = null; },
    update(dt) { return tick(dt, app.store); },
    onPointer(type, p, e) {
      if (!app || !app.box) return;
      const view = layout(app.box);
      if (type === 'pointerdown') {
        press = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp };
        return;
      }
      if (!press || e.pointerId !== press.id) return;
      const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y) > TAP_SLOP;
      if (type === 'pointerup' && !moved && e.timeStamp - press.time <= TAP_TIME) {
        onFeedTap(app.store, view, p);
        app.vibrate();
        app.invalidate();
      }
      if (type === 'pointerup' || type === 'pointercancel' || moved) press = null;
    },
    render(ctx) {
      if (!app) return;
      drawScene(ctx, app, false);
    },
  };
}
