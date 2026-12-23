import { game, start, tick, addTrail, finishDraw, board, inside, drawBackground, drawHud, drawBoard, drawHint, drawButton } from '../tanghua.js';

export function createScene() {
  let app = null;
  let dragId = null;

  return {
    mount(hostApp) { app = hostApp; dragId = null; },
    unmount() { app = null; dragId = null; },
    onLayout() { dragId = null; },
    cancelPress() { dragId = null; },
    update() { return tick(); },
    onPointer(type, p, e) {
      if (!app || !app.box) return;
      const view = board(app.box);
      if (type === 'pointerdown') {
        if (game.state !== 'play' && inside(p, view.button)) {
          start();
          app.vibrate();
          app.invalidate();
          return;
        }
        if (game.state === 'play' && inside(p, view.button)) {
          if (finishDraw(app.store)) app.vibrate();
          app.invalidate();
          return;
        }
        if (game.state === 'play') {
          dragId = e.pointerId;
          addTrail(view, p);
          app.invalidate();
        }
        return;
      }
      if (e.pointerId !== dragId) return;
      if (type === 'pointermove') {
        addTrail(view, p);
        app.invalidate();
      } else if (type === 'pointerup' || type === 'pointercancel') {
        dragId = null;
      }
    },
    render(ctx) {
      if (!app) return;
      drawBackground(ctx, app.canvas);
      if (!app.box) return;
      const view = board(app.box);
      app.applyDesignTransform(ctx);
      drawHud(ctx, app.font, app.box, Math.max(app.store.best, game.score));
      drawBoard(ctx, view, true);
      drawHint(ctx, app.font, view);
      if (game.state !== 'play') drawButton(ctx, app.font, game.state === 'over' ? '再画一轮' : '开始画糖', view.button);
      else drawButton(ctx, app.font, '画好了', view.button);
    },
  };
}
