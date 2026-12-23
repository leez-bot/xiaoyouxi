import { game, start, tick, seal, pullBy, layout, hitBlob, inside, drawBackground, drawHud, drawStall, drawHint, drawButton } from '../tangren.js';

export function createScene() {
  let app = null;
  let dragId = null;
  let lastX = 0;
  let lastY = 0;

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
        if (game.state === 'play' && game.phase === 'blow' && hitBlob(view, p)) {
          seal(app.store);
          app.vibrate();
          app.invalidate();
          return;
        }
        if (game.state === 'play' && game.phase === 'shape' && hitBlob(view, p)) {
          dragId = e.pointerId;
          lastX = p.x;
          lastY = p.y;
        }
        return;
      }
      if (e.pointerId !== dragId) return;
      if (type === 'pointermove') {
        pullBy(Math.hypot(p.x - lastX, p.y - lastY));
        lastX = p.x;
        lastY = p.y;
        app.invalidate();
      } else if (type === 'pointerup' || type === 'pointercancel') {
        dragId = null;
      }
    },
    render(ctx) {
      if (!app) return;
      drawBackground(ctx, app.canvas);
      if (!app.box) return;
      const view = layout(app.box);
      app.applyDesignTransform(ctx);
      drawHud(ctx, app.font, app.box, Math.max(app.store.best, game.score));
      drawStall(ctx, view);
      if (game.state === 'play' && game.phase === 'shape') {
        ctx.fillStyle = '#ffe7c2';
        ctx.font = '28px ' + app.font;
        ctx.textAlign = 'center';
        ctx.fillText('按住糖泡向外拉，捏出耳朵', view.cx, view.button.y - 36);
      } else {
        drawHint(ctx, app.font, view);
      }
      if (game.state !== 'play') drawButton(ctx, app.font, game.state === 'over' ? '再吹一锅' : '开始吹糖', view.button);
    },
  };
}
