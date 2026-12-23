import { game, start, tick, pour, setAim, layout, hitLadle, inside, drawBackground, drawHud, drawScene, drawHint, drawButton } from '../tiehua.js';

export function createScene() {
  let app = null;
  let dragId = null;
  let lastX = 0;
  let dragged = false;

  return {
    mount(hostApp) { app = hostApp; dragId = null; dragged = false; },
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
        if (game.state === 'play' && game.phase === 'aim') {
          dragId = e.pointerId;
          lastX = p.x;
          dragged = false;
        }
        return;
      }
      if (e.pointerId !== dragId) return;
      if (type === 'pointermove') {
        const dx = p.x - lastX;
        if (Math.abs(p.x - lastX) > 0) setAim(dx);
        if (Math.abs(dx) > 14) dragged = true;
        lastX = p.x;
        app.invalidate();
      } else if (type === 'pointerup' || type === 'pointercancel') {
        if (type === 'pointerup' && !dragged && game.phase === 'aim' && (hitLadle(view, p) || inside(p, view.button))) {
          pour(app.store, view, true);
          app.vibrate();
        }
        dragId = null;
        app.invalidate();
      }
    },
    render(ctx) {
      if (!app) return;
      drawBackground(ctx, app.canvas);
      if (!app.box) return;
      const view = layout(app.box);
      app.applyDesignTransform(ctx);
      drawHud(ctx, app.font, app.box, Math.max(app.store.best, game.score));
      drawScene(ctx, view, true);
      drawHint(ctx, app.font, view);
      if (game.state !== 'play') drawButton(ctx, app.font, game.state === 'over' ? '再打一炉' : '开始打铁花', view.button);
      else if (game.phase === 'aim') drawButton(ctx, app.font, '泼出去', view.button);
    },
  };
}
