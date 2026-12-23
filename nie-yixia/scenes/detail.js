// 详情页：从 Feed 进来接着这一局。详情页冷启动从开局玩起。点按立即生效，也可以按住轻轻拖着捏。
import { game, start, tick, squeeze, layout, hitBlob, inside, drawBackground, drawHud, drawBlob, drawHint, drawButton } from '../squish.js';

export function createScene() {
  let app = null;
  let dragId = null;
  let lastSqueeze = 0;

  return {
    mount(hostApp) { app = hostApp; dragId = null; },
    unmount() { app = null; dragId = null; },
    onLayout() { dragId = null; },
    cancelPress() { dragId = null; },
    update(dt) { return tick(dt, app.store); },

    onPointer(type, p, e) {
      if (!app || !app.box) return;
      const view = layout(app.box);
      if (type === 'pointerdown') {
        if (game.state !== 'play' && inside(p, view.button)) {
          start();
          app.vibrate();
          app.invalidate();
          return;
        }
        if (hitBlob(view, p)) {
          dragId = e.pointerId;
          squeeze(app.store);
          lastSqueeze = performance.now();
          app.vibrate();
          app.invalidate();
        }
        return;
      }
      if (e.pointerId !== dragId) return;
      if (type === 'pointermove' && hitBlob(view, p) && performance.now() - lastSqueeze > 90) {
        squeeze(app.store);
        lastSqueeze = performance.now();
        app.invalidate();
      } else if (type === 'pointerup' || type === 'pointercancel') {
        dragId = null;
      }
    },

    render(ctx) {
      if (!app) return;
      drawBackground(ctx, app.canvas, true);
      if (!app.box) return;
      const view = layout(app.box);
      app.applyDesignTransform(ctx);
      drawHud(ctx, app.font, app.box, app.store.best);
      drawBlob(ctx, view);
      if (game.state === 'play') {
        ctx.fillStyle = '#6d463c';
        ctx.font = '30px ' + app.font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('按住拖一拖，也能连着捏', view.cx, Math.min(app.box.bottom - 48, view.cy + view.radius + 56));
      } else {
        drawHint(ctx, app.font, view);
        drawButton(ctx, app.font, game.state === 'over' ? '再来一局' : '开始捏', view.button, false);
      }
    },
  };
}
