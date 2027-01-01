// Feed 和详情共用的一局：输入映射、事件转声音/震动/粒子、首屏资源。
// Feed 只认独立单击；详情多了滑推、拖进兜和按住撑兜。

import { createGame } from './game.js';
import { layout, candidateSlots, inRect, drawScene, drawLoading, spawnFx, tickFx, resetFx } from './render.js';
import { loadFirst, loadRest, initAudio, playSfx, setBgm, retryBgm, image } from './assets.js';

const POCKET_HOLD = 0.25;
const SWIPE_PUSH = 46;
const DRAG_START = 40;

const game = createGame();
const ui = { detail: false, pushT: 0, drag: null };
let host = null;
let firstReady = false;
let restLoading = false;
let mountedOnce = false;
let entering = false;
const touches = new Map();

function relayout() {
  return host && host.box ? layout(host.box, ui.detail, game.state.rel, game.state.mode) : null;
}

export function mountScene(app, detail) {
  host = app;
  ui.detail = detail;
  game.setDetail(detail);
  ui.drag = null;
  touches.clear();
  game.setPocketHeld(false);
  game.setGripped(false);
  if (mountedOnce) game.pauseForSwitch();
  mountedOnce = true;
  if (!firstReady) {
    loadFirst(game.state.candidates, app.invalidate).then(function () {
      firstReady = true;
      app.invalidate();
    });
  }
  initAudio();
}

export function unmountScene() {
  touches.clear();
  ui.drag = null;
  game.setPocketHeld(false);
  game.setGripped(false);
}

// 首帧要有背景和候选亲戚，不拿纯色当首屏
export function isSceneReady() {
  return firstReady && !!image('bg-hallway');
}

export function loadDeferred() {
  if (restLoading || !host) return;
  restLoading = true;
  loadRest(host.invalidate);
}

export function onVisibility(visible, scene) {
  setBgm(visible && (scene === 'feed' || scene === 'detail'));
}

function handleEvents(view) {
  const events = game.drain();
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.type === 'sfx') playSfx(ev.name);
    else if (ev.type === 'vibrate') host.vibrate();
    else if ((ev.type === 'fx' || ev.type === 'manners') && view) spawnFx(Object.assign({ kind: ev.kind || 'manners' }, ev), view, game.state);
    else if (ev.type === 'roundEnd') host.store.meet(ev.result.rel);
    else if (ev.type === 'final') host.store.recordBest(ev.final.score);
    else if (ev.type === 'restart') resetFx();
  }
}

export function updateScene(dt) {
  if (!host) return false;
  ui.pushT = Math.max(0, ui.pushT - dt);
  touches.forEach(function (t) {
    if (t.zone === 'pocket' && !t.held && !t.moved && performance.now() - t.time > POCKET_HOLD * 1000) {
      t.held = true;
      game.setPocketHeld(true);
      host.vibrate();
    }
  });
  game.tick(dt);
  tickFx(dt);
  handleEvents(relayout());
  return true;
}

export function renderScene(ctx) {
  if (!host) return;
  if (!isSceneReady()) return drawLoading(ctx, host);
  drawScene(ctx, host, game, ui);
}

function enterDetail() {
  if (entering || typeof dy.enterDetail !== 'function') return;
  entering = true;
  try {
    dy.enterDetail({
      complete: function () { entering = false; },
    });
  } catch (err) {
    entering = false;
    console.warn('[detail] 进入详情失败', err);
  }
  // 部分宿主不回 complete，切页结果以 onLifecycleChange 为准
  setTimeout(function () { entering = false; }, 1500);
}

// 一次点按：Feed 的全部操作，详情里单手玩家也走这里
export function tapAt(p) {
  const view = relayout();
  if (!view) return;
  retryBgm();
  const g = game.state;
  if (!ui.detail && g.mode !== 'result' && inRect(p, view.entry)) return enterDetail();
  if (g.mode === 'select') {
    const slots = candidateSlots(view, g.candidates.length);
    for (let i = 0; i < slots.length; i++) {
      if (inRect(p, slots[i])) {
        if (game.choose(i)) host.vibrate();
        break;
      }
    }
  } else if (g.mode === 'play') {
    if (game.anyTap()) return;
    if (g.phase === 'tussle') {
      if (game.push()) ui.pushT = 0.22;
    } else if (g.phase === 'leave') {
      if (inRect(p, view.push)) game.grab();
    } else if (inRect(p, view.push)) {
      if (game.push()) ui.pushT = 0.22;
    } else if (inRect(p, view.pocket)) {
      game.take();
    }
  } else if (g.mode === 'result') {
    if (g.modeT > 2.4 && inRect(p, view.again)) {
      game.restart();
      host.vibrate();
    }
  }
  handleEvents(view);
}

// ---------------- 详情手势 ----------------
export function detailPointer(type, p, e) {
  const view = relayout();
  if (!view) return;
  const g = game.state;
  if (type === 'pointerdown') {
    retryBgm();
    let zone = 'other';
    if (g.mode === 'play' && inRect(p, view.push)) zone = 'push';
    else if (g.mode === 'play' && inRect(p, view.pocket)) zone = 'pocket';
    touches.set(e.pointerId, { zone: zone, x: p.x, y: p.y, time: performance.now(), moved: false, acted: false, held: false });
    return;
  }
  const t = touches.get(e.pointerId);
  if (!t) return;
  if (type === 'pointermove') {
    const dx = p.x - t.x;
    const dy = p.y - t.y;
    if (Math.hypot(dx, dy) > 36) t.moved = true;
    if (t.zone === 'push' && !t.acted && g.mode === 'play') {
      if (dy < -SWIPE_PUSH) {
        t.acted = true;
        if (game.anyTap()) { handleEvents(view); return; }
        if (g.phase === 'leave') game.grab();
        else if (game.push()) ui.pushT = 0.22;
        handleEvents(view);
      } else if ((dy > DRAG_START || dx < -DRAG_START) && g.phase !== 'leave' && g.phase !== 'doze') {
        t.acted = true;
        t.dragging = true;
        game.setGripped(true);
      }
    }
    if (t.dragging) ui.drag = { x: p.x, y: p.y };
    return;
  }
  touches.delete(e.pointerId);
  if (type === 'pointercancel') {
    if (t.held) game.setPocketHeld(false);
    if (t.dragging) { ui.drag = null; game.setGripped(false); }
    return;
  }
  if (t.dragging) {
    ui.drag = null;
    game.setGripped(false);
    if (inRect(p, view.pocket)) game.take();
    handleEvents(view);
    return;
  }
  if (t.held) {
    game.setPocketHeld(false);
    return;
  }
  if (!t.acted && performance.now() - t.time < 750) {
    if (!t.moved || t.zone === 'push') tapAt(p);
  }
}

export function cancelTouches() {
  touches.clear();
  ui.drag = null;
  game.setPocketHeld(false);
  game.setGripped(false);
}

// 本地自动化试玩读状态和布局用
if (typeof window !== 'undefined') {
  window.__hongbao = game;
  window.__hongbaoView = relayout;
}
