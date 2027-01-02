// Feed 和详情共用的一局：输入映射、事件转声音/震动/粒子、首屏资源。
// Feed 只认独立单击；详情多了滑推、拖进兜和按住撑兜。

import { createGame } from './game.js';
import { layout, candidateSlots, inRect, drawScene, drawLoading, spawnFx, tickFx, resetFx } from './render.js';
import { loadFirst, loadRest, initAudio, playSfx, setBgm, retryBgm, image, playVoice, stopVoice, preloadVoice, isAudioUnlocked } from './assets.js';
import { pickAccent, relVoicePath, momVoicePath, resultMomLine, VOICE_TABLES } from './voice.js';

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
  const on = visible && (scene === 'feed' || scene === 'detail');
  setBgm(on);
  if (!on) stopVoice();
}


// ---------------- 人物语音 ----------------
// 每次亲戚出场随机一种口音；气泡对象换了就说明出了新的一句，同步播对应语音。
let voiceRel = null;
let voiceAccent = null;
let lastRelBubble = null;
let lastMomBubble = null;
let resultVoiceDone = false;
// 第一次点按之前出现的气泡不能出声，点按解锁后如果这句还在就补播
let lockedPending = null;
const voiceLog = [];

function noteVoice(who, accent, text, path, played) {
  voiceLog.push({ who: who, accent: accent, text: text, path: path, played: played });
  if (voiceLog.length > 40) voiceLog.shift();
}

function syncVoice() {
  const g = game.state;
  if (g.rel !== voiceRel) {
    voiceRel = g.rel;
    voiceAccent = g.rel ? pickAccent(g.rel.key) : null;
    if (voiceAccent) {
      preloadVoice(Object.keys(VOICE_TABLES.rel).map(function (t) { return relVoicePath(voiceAccent, t); }));
    }
  }
  let relNew = null;
  let momNew = null;
  if (g.bubble !== lastRelBubble) {
    lastRelBubble = g.bubble;
    if (g.bubble && !g.bubble.perfect) relNew = g.bubble.text;
  }
  if (g.momBubble !== lastMomBubble) {
    lastMomBubble = g.momBubble;
    if (g.momBubble) momNew = g.momBubble.text;
  }
  if (g.mode === 'result' && g.final) {
    // 结算页妈妈的气泡在 1.3 秒时出现
    if (!resultVoiceDone && g.modeT >= 1.3) {
      resultVoiceDone = true;
      momNew = resultMomLine(g.final);
    }
  } else {
    resultVoiceDone = false;
  }
  if (!relNew && !momNew && lockedPending && isAudioUnlocked()) {
    const p = lockedPending;
    lockedPending = null;
    if (p.bubble === (p.who === 'rel' ? g.bubble : g.momBubble) || p.who === 'result') {
      if (p.who === 'rel') relNew = p.text; else momNew = p.text;
    }
  }
  // 同一时刻两边都开口时，先播亲戚，妈妈这句让位；之后新的一句会打断上一句
  if (relNew) {
    const path = relVoicePath(voiceAccent, relNew);
    if (path) {
      const played = playVoice(path);
      if (!played && !isAudioUnlocked()) lockedPending = { who: 'rel', text: relNew, bubble: g.bubble };
      noteVoice('rel', voiceAccent, relNew, path, played);
    }
  } else if (momNew) {
    const path = momVoicePath(momNew);
    if (path) {
      const played = playVoice(path);
      if (!played && !isAudioUnlocked()) lockedPending = { who: g.mode === 'result' ? 'result' : 'mom', text: momNew, bubble: g.momBubble };
      noteVoice('mom', 'mom', momNew, path, played);
    }
  }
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
    else if (ev.type === 'restart') { resetFx(); stopVoice(); }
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
  syncVoice();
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
  syncVoice();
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
        if (game.anyTap()) { handleEvents(view); syncVoice(); return; }
        if (g.phase === 'leave') game.grab();
        else if (game.push()) ui.pushT = 0.22;
        handleEvents(view);
        syncVoice();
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
    syncVoice();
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
  window.__hongbaoVoice = function () { return { accent: voiceAccent, unlocked: isAudioUnlocked(), log: voiceLog.slice() }; };
}
