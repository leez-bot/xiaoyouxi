// 套圈：看摊、选圈、等摊位停稳、看出手。一局八圈。
const PRIZES = [
  { id: 0, name: '糖瓜', row: 0, score: 12 },
  { id: 1, name: '窗花', row: 0, score: 14 },
  { id: 2, name: '灯笼', row: 1, score: 22 },
  { id: 3, name: '福桶', row: 1, score: 26 },
  { id: 4, name: '泥人', row: 2, score: 40 },
  { id: 5, name: '大泥人', row: 2, score: 46 },
];

export const game = {
  state: 'ready', score: 0, rings: 8, thinLeft: 3, thin: false, hint: '先看摊，再选圈',
  taken: [], gone: [], shiftRow: -1, shift: 0, wait: 0, clock: 6, streak: 0,
  flying: false, newBest: false, log: [], aimX: 0, aimY: 0, aiming: false,
};

function remain() {
  return PRIZES.filter(function (p) { return game.gone.indexOf(p.id) < 0; });
}

export function start() {
  Object.assign(game, {
    state: 'play', score: 0, rings: 8, thinLeft: 3, thin: false, shiftRow: 1, shift: 0,
    wait: 0, clock: 6, streak: 0, flying: false, newBest: false, aiming: false, hint: '点下方选粗圈或细圈，再点年货',
  });
  game.taken = [];
  game.gone = [];
  game.log = [];
}

function finish(store) {
  game.state = 'over';
  game.newBest = game.score > store.best;
  store.recordBest(game.score);
}

export function result() {
  const s = game.score;
  if (s >= 170) return { title: '后排也收了', line: '泥人都拎回来了。', color: '#c45c28', stamp: '后' };
  if (s >= 100) return { title: '年货满手', line: '这一摊被你套走好几件。', color: '#d9782e', stamp: '满' };
  if (s >= 40) return { title: '拎回两样', line: '糖瓜和窗花有了，灯笼还在后排。', color: '#c9843a', stamp: '两' };
  return { title: '空着手', line: '圈还在，摊也还在，再摆一次。', color: '#6a3a28', stamp: '空' };
}

export function tick(dt, store) {
  if (game.state !== 'play') return false;
  game.wait += dt;
  if (game.shiftRow >= 0) {
    game.shift = Math.sin(game.wait * 3) * 18;
    if (game.wait > 1.1) { game.shiftRow = -1; game.shift = 0; }
  } else if (game.wait > 2.4) {
    game.shiftRow = game.rings % 3;
    game.wait = 0;
  }
  if (!game.flying) {
    game.clock -= dt;
    if (game.clock <= 0) {
      game.rings -= 1;
      game.streak = 0;
      game.log.push('超时作废');
      game.clock = 6;
      game.hint = '这一圈超时了';
      if (game.rings <= 0 || remain().length === 0) finish(store);
    }
  }
  return true;
}

export function layout(box) {
  const width = box.right - box.left;
  const cx = (box.left + box.right) / 2;
  const buttonW = Math.min(200, (width - 24) / 2);
  return {
    cx: cx, box: box,
    prizes: PRIZES.map(function (p, i) {
      const col = i % 2;
      const row = p.row;
      return { id: p.id, x: box.left + 30 + col * ((width - 60) / 2), y: box.top + 180 + row * 150, w: (width - 80) / 2, h: 120 };
    }),
    thick: { x: cx - buttonW - 8, y: box.bottom - 230, w: buttonW, h: 72 },
    thin: { x: cx + 8, y: box.bottom - 230, w: buttonW, h: 72 },
    button: { x: cx - 160, y: box.bottom - 124, w: 320, h: 96 },
  };
}
export function inside(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

function throwAt(store, prize, aimErr) {
  if (game.rings <= 0 || game.flying) return;
  game.flying = true;
  const moving = game.shiftRow === prize.row ? Math.abs(game.shift) : 0;
  const err = aimErr + moving + (prize.row === 2 ? 10 : 0) + (game.thin ? 12 : 0);
  const window = game.thin ? 16 : 28;
  let note = '';
  if (err <= window) {
    let gain = prize.score;
    if (game.thin) gain = Math.round(gain * 1.5);
    game.streak += 1;
    if (game.streak >= 4) gain += 15;
    game.score += gain;
    game.gone.push(prize.id);
    game.taken.push(prize.name);
    note = '套中' + prize.name;
  } else if (err <= window + 22) {
    const gain = Math.round(prize.score * 0.2);
    game.score += gain;
    game.streak = 0;
    note = '擦边';
  } else {
    game.streak = 0;
    note = '扔空';
  }
  if (game.thin) game.thinLeft -= 1;
  if (game.thinLeft <= 0) game.thin = false;
  game.rings -= 1;
  game.clock = 6;
  game.log.push(note);
  game.hint = note;
  game.flying = false;
  if (game.rings <= 0 || remain().length === 0) finish(store);
}

export function onFeedTap(store, view, p) {
  if (game.state !== 'play') { if (inside(p, view.button)) start(); return; }
  if (inside(p, view.thick)) { game.thin = false; game.hint = '粗圈好套，分按原价'; return; }
  if (inside(p, view.thin) && game.thinLeft > 0) { game.thin = true; game.hint = '细圈难套，套中乘 1.5'; return; }
  view.prizes.forEach(function (slot) {
    if (!inside(p, slot) || game.gone.indexOf(slot.id) >= 0) return;
    const prize = PRIZES[slot.id];
    throwAt(store, prize, 8);
  });
}

export function onDetailDown(store, view, p) {
  if (game.state !== 'play') { if (inside(p, view.button)) start(); return null; }
  if (inside(p, view.thick) || inside(p, view.thin)) { onFeedTap(store, view, p); return null; }
  game.aiming = true;
  game.aimX = p.x;
  game.aimY = p.y;
  return { kind: 'throw', x: p.x, y: p.y };
}
export function onDetailMove(store, view, p, drag) {
  if (!drag || drag.kind !== 'throw') return;
  game.aimX = p.x;
  game.aimY = p.y;
}
export function onDetailPinch(store, view, pinch) {
  if (game.state !== 'play' || pinch.done || !pinch.start) return;
  const scale = pinch.gap / pinch.start;
  if (scale < 0.84 && game.thinLeft > 0) {
    game.thin = true;
    game.hint = '双指合拢，换成细圈';
    pinch.done = true;
  } else if (scale > 1.18) {
    game.thin = false;
    game.hint = '双指拉开，换回粗圈';
    pinch.done = true;
  }
}

export function onDetailUp(store, view, p, drag) {
  game.aiming = false;
  if (!drag || drag.kind !== 'throw' || game.state !== 'play') return;
  const dx = p.x - drag.x;
  const dy = drag.y - p.y;
  const dist = Math.hypot(dx, dy);
  let best = null;
  let bestD = 1e9;
  view.prizes.forEach(function (slot) {
    if (game.gone.indexOf(slot.id) >= 0) return;
    const tx = slot.x + slot.w / 2 + (game.shiftRow === PRIZES[slot.id].row ? game.shift : 0);
    const ty = slot.y + slot.h / 2;
    const aimX = drag.x + dx * 1.4;
    const aimY = drag.y - dist * 1.6;
    const d = Math.hypot(aimX - tx, aimY - ty);
    if (d < bestD) { bestD = d; best = PRIZES[slot.id]; }
  });
  if (!best) return;
  throwAt(store, best, Math.max(0, bestD - 20) * 0.35 + (dist < 40 ? 30 : 0));
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export function drawScene(ctx, app, detail) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#8a3b1d'; ctx.fillRect(0, 0, app.canvas.width, app.canvas.height);
  ctx.fillStyle = '#c46a32'; ctx.fillRect(0, Math.floor(app.canvas.height * 0.72), app.canvas.width, Math.ceil(app.canvas.height * 0.28));
  if (!app.box) return;
  const view = layout(app.box);
  app.applyDesignTransform(ctx);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff1d6'; ctx.font = '50px ' + app.font;
  ctx.fillText(game.state === 'ready' ? '套圈' : String(game.score), view.cx, app.box.top + 44);
  ctx.font = '26px ' + app.font;
  ctx.fillText(game.state === 'play' ? ('剩 ' + game.rings + ' 圈    细圈 ' + game.thinLeft + '    ' + Math.ceil(game.clock) + ' 秒') : ('最高 ' + app.store.best), view.cx, app.box.top + 96);
  if (game.state === 'over') { drawResult(ctx, app, view); return; }

  view.prizes.forEach(function (slot) {
    const prize = PRIZES[slot.id];
    const gone = game.gone.indexOf(slot.id) >= 0;
    const dx = game.shiftRow === prize.row ? game.shift : 0;
    ctx.fillStyle = gone ? 'rgba(255,255,255,0.15)' : '#f0c070';
    roundRect(ctx, slot.x + dx, slot.y, slot.w, slot.h, 16); ctx.fill();
    ctx.fillStyle = '#5a2410'; ctx.font = '28px ' + app.font;
    ctx.fillText(gone ? '空位' : prize.name, slot.x + dx + slot.w / 2, slot.y + 46);
    if (!gone) ctx.fillText(String(prize.score) + ' 分', slot.x + dx + slot.w / 2, slot.y + 84);
  });
  drawMini(ctx, app.font, '粗圈', view.thick, !game.thin);
  drawMini(ctx, app.font, '细圈 ' + game.thinLeft, view.thin, game.thin);
  if (detail && game.aiming) {
    ctx.strokeStyle = game.thin ? '#f4efe4' : '#ffe08a';
    ctx.lineWidth = game.thin ? 4 : 8;
    ctx.beginPath(); ctx.arc(game.aimX, game.aimY, game.thin ? 22 : 30, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#fff1d6'; ctx.font = '28px ' + app.font;
  ctx.fillText(detail && game.state === 'play' ? '按住圈拖向摊位，松手扔出。双指合拢换细圈' : game.hint, view.cx, view.thick.y - 28);
  if (game.state !== 'play') drawButton(ctx, app.font, '开始套圈', view.button);
}

function drawResult(ctx, app, view) {
  const tier = result();
  ctx.fillStyle = tier.color;
  roundRect(ctx, app.box.left + 12, app.box.top + 128, app.box.right - app.box.left - 24, 500, 28); ctx.fill();
  ctx.fillStyle = '#fff8ee'; ctx.font = '52px ' + app.font; ctx.fillText(tier.title, view.cx, app.box.top + 200);
  ctx.font = '28px ' + app.font;
  ctx.fillText('本局 ' + game.score + '    最高 ' + Math.max(app.store.best, game.score), view.cx, app.box.top + 270);
  ctx.fillText(tier.line, view.cx, app.box.top + 330);
  ctx.fillText(game.taken.length ? game.taken.join('、') : '没有套中', view.cx, app.box.top + 400);
  drawButton(ctx, app.font, '再套一局', view.button);
}
function drawMini(ctx, font, label, r, on) {
  ctx.fillStyle = on ? '#f0c070' : '#6a3018'; roundRect(ctx, r.x, r.y, r.w, r.h, 16); ctx.fill();
  ctx.fillStyle = on ? '#5a2410' : '#fff1d6'; ctx.font = '26px ' + font; ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
}
function drawButton(ctx, font, label, r) {
  ctx.fillStyle = '#f0c070'; roundRect(ctx, r.x, r.y, r.w, r.h, r.h / 2); ctx.fill();
  ctx.fillStyle = '#5a2410'; ctx.font = '40px ' + font; ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
}
