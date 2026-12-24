import { tick, layout, onDetailDown, onDetailMove, onDetailUp, onDetailPinch, drawScene } from '../tangyuan.js';

export function createScene() {
  let app = null;
  let dragId = null;
  let drag = null;
  const pointers = new Map();
  let pinch = null;

  function pinchGap() {
    const pts = Array.from(pointers.values());
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  function clearTouch() {
    dragId = null;
    drag = null;
    pointers.clear();
    pinch = null;
  }

  return {
    mount(hostApp) { app = hostApp; clearTouch(); },
    unmount() { app = null; clearTouch(); },
    onLayout() { clearTouch(); },
    cancelPress() { clearTouch(); },
    update(dt) { return tick(dt, app.store); },
    onPointer(type, p, e) {
      if (!app || !app.box) return;
      const view = layout(app.box);
      if (type === 'pointerdown') {
        if (e.pointerType === 'mouse') clearTouch();
        pointers.set(e.pointerId, { x: p.x, y: p.y });
        if (pointers.size >= 2) {
          dragId = null;
          drag = null;
          pinch = { start: pinchGap(), gap: pinchGap() };
          app.invalidate();
          return;
        }
        dragId = e.pointerId;
        drag = onDetailDown(app.store, view, p);
        app.vibrate();
        app.invalidate();
        return;
      }
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: p.x, y: p.y });
      if (pinch && pointers.size >= 2 && type === 'pointermove') {
        pinch.gap = pinchGap();
        if (typeof onDetailPinch === 'function') onDetailPinch(app.store, view, pinch);
        app.invalidate();
        return;
      }
      if (type === 'pointerup' || type === 'pointercancel') {
        pointers.delete(e.pointerId);
        if (pinch) {
          if (pointers.size < 2) pinch = null;
          app.invalidate();
          return;
        }
      }
      if (e.pointerId !== dragId) return;
      if (type === 'pointermove') {
        onDetailMove(app.store, view, p, drag);
        app.invalidate();
      } else if (type === 'pointerup' || type === 'pointercancel') {
        onDetailUp(app.store, view, p, drag);
        pointers.delete(e.pointerId);
        dragId = null;
        drag = null;
        app.invalidate();
      }
    },
    render(ctx) {
      if (!app) return;
      drawScene(ctx, app, true);
    },
  };
}
