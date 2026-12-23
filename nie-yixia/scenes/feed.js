import { game, start, tick, squeeze, layout, hitBlob, inside, drawBackground, drawHud, drawBlob, drawHint, drawButton } from '../squish.js';

const TAP_SLOP = 22;
const TAP_TIME = 750;

export function createScene() {
  let app = null;
  let press = null;
  let pressBtn = false;

  return {
    mount(hostApp) { app = hostApp; press = null; pressBtn = false; },
    unmount() { app = null; press = null; pressBtn = false; },
    onLayout() { press = null; pressBtn = false; },
    cancelPress() { press = null; pressBtn = false; },
    update(dt) { return tick(dt, app.store); },

    onPointer(type, p, e) {
      if (!app || !app.box) return;
      const view = layout(app.box);
      if (type === 'pointerdown') {
        if (!press || e.timeStamp - press.time > TAP_TIME) {
          const onBlob = hitBlob(view, p);
          const onBtn = game.state !== 'play' && inside(p, view.button);
          press = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, blob: onBlob, btn: onBtn };
          pressBtn = onBtn;
          if (onBlob || onBtn) app.invalidate();
        }
        return;
      }
      if (!press || e.pointerId !== press.id) return;
      const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y) > TAP_SLOP;
      if (type === 'pointerup' && !moved && e.timeStamp - press.time <= TAP_TIME) {
        if (press.blob && hitBlob(view, p)) {
          squeeze(app.store);
          app.vibrate();
        } else if (game.state !== 'play' && (press.btn || inside(p, view.button))) {
          start();
          app.vibrate();
        }
      }
      if (type === 'pointerup' || type === 'pointercancel' || moved) {
        press = null;
        pressBtn = false;
        app.invalidate();
      }
    },

    render(ctx) {
      if (!app) return;
      drawBackground(ctx, app.canvas, false);
      if (!app.box) return;
      const view = layout(app.box);
      app.applyDesignTransform(ctx);
      drawHud(ctx, app.font, app.box, app.store.best);
      drawBlob(ctx, view);
      drawHint(ctx, app.font, view);
      if (game.state !== 'play') {
        drawButton(ctx, app.font, game.state === 'over' ? '再来一局' : '开始捏', view.button, pressBtn);
      }
    },
  };
}
