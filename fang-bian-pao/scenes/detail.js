// Detail 场景：点按可玩完，同时支持横向拖动选择条 + 拖动第一人称香头点燃引信
import { createController } from '../bianpao.js';

const TAP_SLOP = 14;

export async function prepareScene() {}

export function createScene() {
  const ctrl = createController({ isDetail: true });
  let gesture = null;

  return {
    mount(app) {
      ctrl.mount(app);
    },
    unmount() {
      gesture = null;
      ctrl.unmount();
    },
    onLayout() {},
    update(dt) {
      return ctrl.update(dt);
    },
    render(ctx) {
      ctrl.render(ctx);
    },
    cancelPress() {
      gesture = null;
      ctrl.cancelPress();
    },
    onPointer(type, point, e) {
      if (type === 'pointerdown') {
        const stripKind = ctrl.hitStrip(point);
        if (stripKind) {
          gesture = { mode: 'strip', stripKind, id: e.pointerId, startX: point.x, startY: point.y, lastX: point.x, moved: false };
        } else if (ctrl.isNearIncense(point)) {
          gesture = { mode: 'incense', id: e.pointerId, startX: point.x, startY: point.y, moved: false };
          ctrl.moveIncense(point);
        } else {
          gesture = { mode: 'tap', id: e.pointerId, startX: point.x, startY: point.y, moved: false };
        }
        return;
      }
      if (!gesture || e.pointerId !== gesture.id) return;

      if (type === 'pointermove') {
        const dist = Math.hypot(point.x - gesture.startX, point.y - gesture.startY);
        if (dist > TAP_SLOP) gesture.moved = true;
        if (gesture.mode === 'strip') {
          const dx = point.x - gesture.lastX;
          gesture.lastX = point.x;
          if (gesture.stripKind === 'scene') ctrl.scrollSceneBy(dx);
          else ctrl.scrollFcBy(dx);
        } else if (gesture.mode === 'incense') {
          ctrl.moveIncense(point);
        }
        return;
      }

      if (type === 'pointercancel') {
        if (gesture.mode === 'incense') ctrl.releaseIncense();
        gesture = null;
        return;
      }

      if (type === 'pointerup') {
        const wasMoved = gesture.moved;
        const mode = gesture.mode;
        gesture = null;
        if (mode === 'incense') {
          ctrl.releaseIncense();
          if (!wasMoved) ctrl.handleTap(point);
          return;
        }
        if (!wasMoved) {
          ctrl.handleTap(point);
        }
      }
    },
  };
}
