// 送红包：定金额、一下一下塞进。三轮，分数就是送出的元数。
// Feed 每次独立点按都往里进一截，不看点按间隔。详情里按住袖口、拖红包或双指合拢。
export const game = {
  state: 'ready', score: 0, round: 0, phase: 'set', amount: 100, hint: '先定这一轮的金额',
  progress: 0, need: 8, time: 0, struggle: 0,
  rounds: [], newBest: false, holding: false, detailScene: false, packShift: 0,
};

function needTaps() {
  return 6 + Math.round((game.amount - 10) / 20) + game.round * 2;
}

export function start() {
  Object.assign(game, {
    state: 'play', score: 0, round: 0, phase: 'set', amount: 100, progress: 0,
    time: 0, struggle: 0, newBest: false, holding: false, packShift: 0,
    hint: '金额可改，默认 100 元',
  });
  game.rounds = [];
}

function finish(store) {
  game.state = 'over';
  game.phase = 'over';
  game.newBest = game.score > store.best;
  store.recordBest(game.score);
}

function coeff(t) {
  if (t <= 5) return 1.5;
  if (t <= 9) return 1.2;
  return 1;
}

function endRound(store, ok) {
  const used = ok ? game.time : 15;
  const yuan = ok ? Math.round(game.amount * (game.detailScene ? coeff(game.time) : 1)) : 0;
  game.score += yuan;
  game.rounds.push({ time: used, yuan: yuan, ok: ok });
  game.phase = 'mini';
  game.hint = ok ? '送进了' : '没送进';
}

export function result() {
  const ok = game.rounds.filter(function (r) { return r.ok; }).length;
  const fast = ok === 3 && game.rounds.every(function (r) { return r.time <= 5; });
  if (fast) return { title: '手比人快', line: '三只红包都在对方反应过来之前进了包。', color: '#c42828', stamp: '快' };
  if (ok === 3) return { title: '三回都按住了', line: '三轮用时和总元数一起记下。', color: '#d43a2a', stamp: '三' };
  if (ok === 2) return { title: '追上两回', line: '手里的红包送出去大半。', color: '#d9782e', stamp: '两' };
  if (ok === 1) return { title: '塞进一只', line: '有一只红包留在包里了。另外两轮还能追。', color: '#c9843a', stamp: '一' };
  return { title: '人跑了', line: '包还敞着，人已经到门口了。再按住一次。', color: '#6a3030', stamp: '跑' };
}

export function tick(dt, store) {
  if (game.state !== 'play') return false;
  if (game.phase === 'push') {
    game.time += dt;
    if (game.detailScene) {
      const speed = 0.18 + game.round * 0.08;
      if (!game.holding) {
        game.progress = Math.max(0, game.progress - dt * (0.28 + speed));
        game.struggle += dt * speed;
      }
      if (game.time >= 15 || (game.progress <= 0 && game.struggle > 1.1) || game.struggle > 1.6) {
        endRound(store, false);
      }
    } else if (game.time >= 20) {
      endRound(store, false);
    }
    return true;
  }
  return true;
}

export function layout(box) {
  const cx = (box.left + box.right) / 2;
  return {
    cx: cx, box: box,
    minus: { x: box.left + 16, y: box.top + 160, w: 100, h: 72 },
    plus: { x: box.right - 116, y: box.top + 160, w: 100, h: 72 },
    sleeve: { x: box.left + 20, y: box.top + 520, w: 160, h: 120 },
    pack: { x: cx + 20, y: box.top + 500, w: 180, h: 140 },
    button: { x: cx - 160, y: box.bottom - 124, w: 320, h: 96 },
  };
}
export function inside(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

function stuff() {
  game.progress = Math.min(1, game.progress + 1 / game.need);
  game.struggle = Math.max(0, game.struggle - 0.08);
  game.hint = '往里塞 ' + Math.round(game.progress * 100) + '%';
}

export function onFeedTap(store, view, p) {
  game.detailScene = false;
  game.holding = true;
  if (game.state !== 'play') { if (inside(p, view.button)) start(); return; }
  if (game.phase === 'set' || game.phase === 'mini') {
    if (game.phase === 'mini' && inside(p, view.button)) {
      if (game.round >= 2) finish(store);
      else { game.round += 1; game.phase = 'set'; game.hint = '下一轮，可改金额'; }
      return;
    }
    if (inside(p, view.minus)) game.amount = Math.max(10, game.amount - 10);
    if (inside(p, view.plus)) game.amount = Math.min(200, game.amount + 10);
    if (inside(p, view.button)) {
      game.phase = 'push';
      game.progress = 0;
      game.time = 0;
      game.struggle = 0;
      game.need = needTaps();
      game.holding = true;
      game.struggle = 0;
      game.packShift = 0;
      game.hint = '点一下红包或包口，塞进一截';
    }
    return;
  }
  if (game.phase === 'push' && (inside(p, view.pack) || inside(p, view.sleeve) || p.y > view.box.top + 400)) {
    stuff();
    if (game.progress >= 1) endRound(store, true);
  }
}

export function onDetailDown(store, view, p) {
  game.detailScene = true;
  if (game.state !== 'play') { if (inside(p, view.button)) start(); return null; }
  if (game.phase === 'push') {
    if (inside(p, view.sleeve) || p.x < view.cx - 20) { game.holding = true; game.hint = '按住袖口，把红包拖进包口'; return { kind: 'hold' }; }
    if (inside(p, view.pack) || p.y > view.box.top + 400) return { kind: 'push', x: p.x, y: p.y };
    return { kind: 'tap' };
  }
  if (game.phase === 'set' || game.phase === 'mini') {
    if (game.phase === 'mini' && inside(p, view.button)) {
      if (game.round >= 2) finish(store);
      else { game.round += 1; game.phase = 'set'; game.hint = '下一轮，可改金额'; }
      return null;
    }
    if (inside(p, view.minus)) game.amount = Math.max(10, game.amount - 10);
    if (inside(p, view.plus)) game.amount = Math.min(200, game.amount + 10);
    if (inside(p, view.button)) {
      game.phase = 'push';
      game.progress = 0;
      game.time = 0;
      game.struggle = 0;
      game.need = needTaps();
      game.holding = false;
      game.packShift = 0;
      game.hint = '按住袖口，把红包拖进包口';
    }
  }
  return null;
}
export function onDetailMove(store, view, p, drag) {
  if (!drag || drag.kind !== 'push') return;
  game.packShift = Math.max(-40, Math.min(80, drag.y - p.y));
}
export function onDetailUp(store, view, p, drag) {
  if (drag && drag.kind === 'hold') game.holding = false;
  if (drag && drag.kind === 'push' && game.phase === 'push') {
    if (drag.y - p.y > 36 || Math.hypot(p.x - drag.x, p.y - drag.y) < 18) stuff();
    game.packShift = 0;
    if (game.progress >= 1) endRound(store, true);
  }
}

export function onDetailPinch(store, view, pinch) {
  if (game.state !== 'play' || game.phase !== 'push' || !pinch.start) return;
  const scale = pinch.gap / pinch.start;
  if (scale < 0.9) {
    game.holding = true;
    stuff();
    pinch.start = pinch.gap;
    if (game.progress >= 1) endRound(store, true);
    game.hint = '双指合拢，按住袖口往里送';
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export function drawScene(ctx, app, detail) {
  game.detailScene = !!detail;
  if (!detail) game.holding = true;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#7a1e1e'; ctx.fillRect(0, 0, app.canvas.width, app.canvas.height);
  if (!app.box) return;
  const view = layout(app.box);
  app.applyDesignTransform(ctx);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe8c8'; ctx.font = '50px ' + app.font;
  ctx.fillText(game.state === 'ready' ? '送红包' : String(game.score) + ' 元', view.cx, app.box.top + 44);
  ctx.font = '26px ' + app.font;
  ctx.fillText('最高 ' + app.store.best + ' 元', view.cx, app.box.top + 96);
  if (game.state === 'over') { drawResult(ctx, app, view); return; }

  if (game.phase === 'set' || game.phase === 'mini') {
    if (game.phase === 'mini') {
      const last = game.rounds[game.rounds.length - 1];
      ctx.font = '32px ' + app.font;
      ctx.fillText('本轮用时 ' + last.time.toFixed(1) + ' 秒', view.cx, app.box.top + 220);
      ctx.fillText(last.ok ? ('本轮送出 ' + last.yuan + ' 元') : '没送进  本轮 0 元', view.cx, app.box.top + 270);
      ctx.fillText('合计 ' + game.score + ' 元', view.cx, app.box.top + 320);
    } else {
      drawMini(ctx, app.font, '减', view.minus);
      drawMini(ctx, app.font, '加', view.plus);
      ctx.font = '40px ' + app.font;
      ctx.fillText(game.amount + ' 元', view.cx, app.box.top + 196);
    }
  }
  if (game.phase === 'push') {
    const flee = game.struggle * 80;
    ctx.fillStyle = '#f0c8a0';
    ctx.beginPath(); ctx.arc(view.cx + flee, app.box.top + 300, 46, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c42828';
    roundRect(ctx, view.pack.x + game.progress * 20, view.pack.y - game.packShift, view.pack.w, view.pack.h, 12); ctx.fill();
    ctx.fillStyle = '#fff1d6'; ctx.font = '28px ' + app.font;
    ctx.fillText('敞口的包', view.pack.x + 90, view.pack.y + 70);
    ctx.fillStyle = '#f0c070';
    roundRect(ctx, view.sleeve.x, view.sleeve.y, view.sleeve.w, view.sleeve.h, 16); ctx.fill();
    ctx.fillStyle = '#5a2410'; ctx.fillText(detail ? (game.holding ? '按住了' : '按住袖口') : '袖口', view.sleeve.x + 80, view.sleeve.y + 60);
    ctx.fillStyle = '#ffe8c8';
    ctx.fillText('用时 ' + game.time.toFixed(1) + ' 秒', view.cx, app.box.top + 200);
    ctx.fillStyle = '#3a1010'; roundRect(ctx, view.box.left + 20, app.box.top + 680, view.box.right - view.box.left - 40, 24, 8); ctx.fill();
    ctx.fillStyle = '#f0c070'; ctx.fillRect(view.box.left + 20, app.box.top + 680, (view.box.right - view.box.left - 40) * game.progress, 24);
  }
  ctx.fillStyle = '#ffe8c8'; ctx.font = '28px ' + app.font;
  ctx.fillText(game.hint, view.cx, view.button.y - 28);
  if (game.state !== 'play') drawButton(ctx, app.font, '开始送', view.button);
  else if (game.phase === 'set') drawButton(ctx, app.font, '开塞', view.button);
  else if (game.phase === 'mini') drawButton(ctx, app.font, game.round >= 2 ? '看总结算' : '下一轮', view.button);
}

function drawResult(ctx, app, view) {
  const tier = result();
  ctx.fillStyle = tier.color;
  roundRect(ctx, app.box.left + 12, app.box.top + 128, app.box.right - app.box.left - 24, 540, 28); ctx.fill();
  ctx.fillStyle = '#fff4dc'; ctx.font = '48px ' + app.font; ctx.fillText(tier.title, view.cx, app.box.top + 190);
  ctx.font = '28px ' + app.font;
  ctx.fillText('总元数 ' + game.score + '    最高 ' + Math.max(app.store.best, game.score), view.cx, app.box.top + 250);
  ctx.fillText(tier.line, view.cx, app.box.top + 300);
  game.rounds.forEach(function (r, i) {
    ctx.fillText('第 ' + (i + 1) + ' 轮  ' + r.time.toFixed(1) + ' 秒  ' + r.yuan + ' 元' + (r.ok ? '' : '  没送进'), view.cx, app.box.top + 350 + i * 36);
  });
  drawButton(ctx, app.font, '再送一轮', view.button);
}
function drawMini(ctx, font, label, r) {
  ctx.fillStyle = '#f0c070'; roundRect(ctx, r.x, r.y, r.w, r.h, 16); ctx.fill();
  ctx.fillStyle = '#5a2410'; ctx.font = '28px ' + font; ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
}
function drawButton(ctx, font, label, r) {
  ctx.fillStyle = '#f0c070'; roundRect(ctx, r.x, r.y, r.w, r.h, r.h / 2); ctx.fill();
  ctx.fillStyle = '#5a2410'; ctx.font = '40px ' + font; ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
}
