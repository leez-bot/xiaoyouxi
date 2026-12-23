import { game, start, tick, seal, layout, hitBlob, inside, drawBackground, drawHud, drawStall, drawHint, drawButton } from '../tangren.js';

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
        if (game.state !== 'play' && inside(p, view.button)) {
          start();
          app.vibrate();
        } else if (game.state === 'play' && game.phase === 'blow' && hitBlob(view, p)) {
          seal(app.store);
          app.vibrate();
        }
        app.invalidate();
      }
      if (type === 'pointerup' || type === 'pointercancel' || moved) press = null;
    },
    render(ctx) {
      if (!app) return;
      drawBackground(ctx, app.canvas);
      if (!app.box) return;
      const view = layout(app.box);
      app.applyDesignTransform(ctx);
      drawHud(ctx, app.font, app.box, Math.max(app.store.best, game.score));
      drawStall(ctx, view);
      drawHint(ctx, app.font, view);
      if (game.state !== 'play') drawButton(ctx, app.font, game.state === 'over' ? '再吹一锅' : '开始吹糖', view.button);
    },
  };
}
