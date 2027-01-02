// Feed 场景：只认独立单击，绝不拦截抖音上下滑手势
import { createController } from '../bianpao.js';

const TAP_SLOP = 16;
const TAP_TIME = 450;

export function createScene() {
  const ctrl = createController({ isDetail: false });
  let down = null;

  return {
    mount(app) {
      ctrl.mount(app);
    },
    unmount() {
      down = null;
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
      down = null;
      ctrl.cancelPress();
    },
    onPointer(type, point, e) {
      if (type === 'pointerdown') {
        down = { id: e.pointerId, x: point.x, y: point.y, at: performance.now() };
        return;
      }
      if (!down || e.pointerId !== down.id) return;
      if (type === 'pointermove') {
        if (Math.hypot(point.x - down.x, point.y - down.y) > TAP_SLOP) {
          down = null; // 视为滑动，交还宿主
        }
        return;
      }
      if (type === 'pointercancel') {
        down = null;
        return;
      }
      if (type === 'pointerup') {
        const dt = performance.now() - down.at;
        const dist = Math.hypot(point.x - down.x, point.y - down.y);
        down = null;
        if (dt <= TAP_TIME && dist <= TAP_SLOP) {
          ctrl.handleTap(point);
        }
      }
    },
  };
}
