// 打铁花：看炉温、选墙、舀铁、再泼。一炉六泼。
const WALLS = [
  { id: 'near', name: '近墙', score: 30, y: 0.42, hit: 54 },
  { id: 'mid', name: '中墙', score: 50, y: 0.32, hit: 42 },
  { id: 'far', name: '远墙', score: 80, y: 0.22, hit: 32 },
];

export const game = {
  state: 'ready', score: 0, thrown: 0, phase: 'prep', hint: '先看炉温，再选墙',
  temp: 0.58, wall: 'near', full: false, scooped: false, time: 0, aim: 0,
  coldStreak: 0, farStreak: 0, lastGain: 0, newBest: false, log: [], sparks: [], wait: 0,
};

export function start() {
  Object.assign(game, {
    state: 'play', score: 0, thrown: 0, phase: 'prep', temp: 0.58, wall: 'near', full: false,
    scooped: false, time: 0, aim: 0, coldStreak: 0, farStreak: 0, lastGain: 0, newBest: false, wait: 0,
    hint: '点风箱补温，选墙，点勺子舀铁',
  });
  game.log = [];
  game.sparks = [];
}

function finish(store) {
  game.state = 'over';
  game.phase = 'over';
  game.newBest = game.score > store.best;
  store.recordBest(game.score);
}

export function result() {
  const s = game.score;
  if (s >= 230) return { title: '远墙连中', line: '远墙也打开了。最高的那一泼还亮着。', color: '#c4512a', stamp: '远' };
  if (s >= 150) return { title: '三面都亮', line: '墙上留下高低不同的花。', color: '#d9782e', stamp: '亮' };
  if (s >= 70) return { title: '近墙开花', line: '近处有花了，远墙还可以再够一次。', color: '#c9843a', stamp: '近' };
  return { title: '炉温不够', line: '铁水没亮起来。下一炉先看温度条。', color: '#6a3a2c', stamp: '冷' };
}

function wall() { return WALLS.find(function (w) { return w.id === game.wall; }) || WALLS[0]; }

export function tick(dt, store) {
  game.time += dt;
  if (game.state === 'play' && game.phase === 'prep') game.temp = Math.max(0.12, game.temp - dt * 0.035);
  for (let i = game.sparks.length - 1; i >= 0; i--) {
    const s = game.sparks[i];
    s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 240 * dt;
    if (s.life <= 0) game.sparks.splice(i, 1);
  }
  if (game.state !== 'play') return game.sparks.length > 0;
  if (game.phase === 'fly') {
    game.wait -= dt;
    if (game.wait <= 0) {
      if (game.thrown >= 6 || game.coldStreak >= 2) finish(store);
      else {
        game.phase = 'prep';
        game.scooped = false;
        game.aim = 0;
        game.hint = '下一泼：看温度，选墙，舀铁';
      }
    }
  }
  return true;
}

export function layout(box) {
  const width = box.right - box.left;
  const height = box.bottom - box.top;
  const cx = (box.left + box.right) / 2;
  const buttonW = Math.min(320, width - 24);
  const wallW = Math.min(140, (width - 36) / 3);
  return {
    cx: cx, left: box.left, right: box.right, top: box.top,
    bellows: { x: box.left + 8, y: box.top + 150, w: 120, h: 72 },
    ladle: { x: cx - 70, y: box.top + height * 0.62, w: 140, h: 70 },
    walls: WALLS.map(function (w, i) {
      return { id: w.id, x: box.left + 12 + i * (wallW + 8), y: box.top + height * 0.46, w: wallW, h: 70 };
    }),
    button: { x: cx - buttonW / 2, y: box.bottom - 124, w: buttonW, h: 96 },
  };
}

export function inside(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

function ringX(view) {
  const span = Math.max(70, (view.right - view.left) * (game.wall === 'far' ? 0.28 : 0.22));
  const speed = game.wall === 'far' ? 1.7 : game.wall === 'mid' ? 1.35 : 1.05;
  return view.cx + Math.sin(game.time * speed) * span;
}

function burst(x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * 0.2 - Math.random() * Math.PI * 0.6;
    const sp = 70 + Math.random() * 150;
    game.sparks.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.7 });
  }
}

function pour(store, view, aimed) {
  if (!game.scooped) { game.hint = '先点勺子舀铁'; return; }
  const w = wall();
  const ring = ringX(view);
  const hitX = aimed ? view.cx + game.aim * Math.max(70, (view.right - view.left) * 0.28) : view.cx;
  const err = Math.abs(hitX - ring);
  let gain = 0;
  let note = '';
  if (game.temp < 0.45) {
    gain = 0; note = '炉温不够，铁水只亮一下'; game.coldStreak += 1; game.farStreak = 0;
  } else {
    game.coldStreak = 0;
    const splash = game.temp > 0.78;
    if (err <= w.hit) {
      gain = w.score;
      if (game.full && game.temp >= 0.45 && game.temp <= 0.78) gain += 15;
      if (w.id === 'far') {
        game.farStreak += 1;
        if (game.farStreak >= 3) gain += 20;
      } else game.farStreak = 0;
      note = '打中' + w.name;
    } else {
      gain = Math.round(w.score * Math.max(0, 0.5 - err / 280));
      note = '泼偏了';
      game.farStreak = 0;
    }
    if (splash) { gain = Math.round(gain * 0.3); note = '铁水过亮，溅开了'; }
  }
  if (game.full && game.wall === 'near' && game.temp > 0.7) gain = Math.round(gain * 0.85);
  game.score += gain;
  game.lastGain = gain;
  game.thrown += 1;
  game.log.push({ wall: w.name, gain: gain, note: note });
  game.phase = 'fly';
  game.wait = 0.8;
  game.hint = note + '  +' + gain;
  burst(hitX, view.top + 220, 8 + Math.round(gain / 10));
}

export function onFeedTap(store, view, p) {
  if (game.state !== 'play') { if (inside(p, view.button)) start(); return; }
  if (game.phase !== 'prep') return;
  if (inside(p, view.bellows)) {
    game.temp = Math.min(0.95, game.temp + 0.12);
    game.hint = game.temp > 0.78 ? '铁水过亮了' : '温度升了一截';
    return;
  }
  view.walls.forEach(function (w) {
    if (inside(p, w)) { game.wall = w.id; game.hint = '这一泼打' + wall().name; }
  });
  if (inside(p, view.ladle)) {
    game.scooped = true;
    game.full = !game.full;
    game.hint = game.full ? '满勺，花大也更沉' : '半勺，花小但好对准';
    return;
  }
  if (inside(p, view.button)) pour(store, view, false);
}

export function onDetailDown(store, view, p) {
  if (game.state !== 'play') { if (inside(p, view.button)) start(); return null; }
  if (game.phase !== 'prep') return null;
  if (inside(p, view.ladle)) {
    if (!game.scooped) {
      game.scooped = true;
      game.full = true;
      game.hint = '满勺，左右拖勺子对准光圈';
    } else {
      game.full = !game.full;
      game.hint = game.full ? '满勺，花大也更沉' : '半勺，花小但好对准';
    }
    return { kind: 'aim', x: p.x };
  }
  onFeedTap(store, view, p);
  return { kind: 'none' };
}

export function onDetailMove(store, view, p, drag) {
  if (!drag || drag.kind !== 'aim' || game.phase !== 'prep') return;
  const maxX = Math.min(view.right - 24, view.cx + 180);
  const x = Math.max(view.left + 24, Math.min(maxX, p.x));
  game.aim = Math.max(-1, Math.min(1, (x - view.cx) / 160));
  game.hint = '拖勺子对准光圈，再点泼出去';
}

export function onDetailUp(store, view, p, drag) {
  if (game.state === 'play' && game.phase === 'prep' && inside(p, view.button)) pour(store, view, true);
}

export function onDetailPinch(store, view, pinch) {
  if (game.state !== 'play' || game.phase !== 'prep' || pinch.done || !pinch.start) return;
  const scale = pinch.gap / pinch.start;
  if (scale > 1.18) {
    game.scooped = true;
    game.full = true;
    game.hint = '双指拉开，舀成满勺';
    pinch.done = true;
  } else if (scale < 0.84) {
    game.scooped = true;
    game.full = false;
    game.hint = '双指合拢，留成半勺';
    pinch.done = true;
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export function drawScene(ctx, app, detail) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#120b09'; ctx.fillRect(0, 0, app.canvas.width, app.canvas.height);
  ctx.fillStyle = '#2a140e'; ctx.fillRect(0, Math.floor(app.canvas.height * 0.68), app.canvas.width, Math.ceil(app.canvas.height * 0.32));
  if (!app.box) return;
  const view = layout(app.box);
  app.applyDesignTransform(ctx);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe1b0'; ctx.font = '50px ' + app.font;
  ctx.fillText(game.state === 'ready' ? '打铁花' : String(game.score), view.cx, app.box.top + 44);
  ctx.font = '26px ' + app.font; ctx.fillStyle = '#f0b27a';
  ctx.fillText(game.state === 'play' ? ('第 ' + Math.min(6, game.thrown + 1) + '/6 泼    最高 ' + app.store.best) : ('最高 ' + app.store.best), view.cx, app.box.top + 96);
  if (game.state === 'over') { drawResult(ctx, app, view); return; }

  const barX = app.box.left + 150;
  const barW = app.box.right - barX - 16;
  ctx.fillStyle = '#3a2218'; roundRect(ctx, barX, app.box.top + 150, barW, 28, 10); ctx.fill();
  ctx.fillStyle = '#3d6b3a'; ctx.fillRect(barX + barW * 0.45, app.box.top + 150, barW * 0.33, 28);
  ctx.fillStyle = game.temp > 0.78 ? '#ffef9a' : '#ff7a32';
  ctx.fillRect(barX, app.box.top + 150, barW * game.temp, 28);
  drawMini(ctx, app.font, '风箱', view.bellows);

  const w = wall();
  const ringY = app.box.top + 280 + (w.id === 'far' ? 0 : w.id === 'mid' ? 40 : 80);
  if (game.state === 'play') {
    ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(ringX(view), ringY, w.hit, 0, Math.PI * 2); ctx.stroke();
  }
  view.walls.forEach(function (btn) {
    ctx.fillStyle = game.wall === btn.id ? '#e36a28' : '#5a3428';
    roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 16); ctx.fill();
    ctx.fillStyle = '#fff6ea'; ctx.font = '26px ' + app.font;
    const name = WALLS.find(function (item) { return item.id === btn.id; }).name;
    ctx.fillText(name, btn.x + btn.w / 2, btn.y + btn.h / 2);
  });

  const ladleX = view.cx + (detail ? game.aim * 120 : 0);
  ctx.fillStyle = '#8d8f96';
  ctx.beginPath(); ctx.ellipse(ladleX, view.ladle.y + 30, 70, 26, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = game.scooped ? '#ff9a3c' : '#5a4038';
  ctx.beginPath(); ctx.ellipse(ladleX, view.ladle.y + 24, game.full ? 48 : 32, 14, 0, 0, Math.PI * 2); ctx.fill();

  game.sparks.forEach(function (s) {
    ctx.globalAlpha = Math.max(0, s.life); ctx.fillStyle = '#ffe08a';
    ctx.beginPath(); ctx.arc(s.x, s.y, 5, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  });
  ctx.fillStyle = '#ffe1b0'; ctx.font = '28px ' + app.font;
  ctx.fillText(game.hint, view.cx, view.button.y - 28);
  if (game.state !== 'play') drawButton(ctx, app.font, '开始打铁花', view.button);
  else if (game.phase === 'prep') drawButton(ctx, app.font, '泼出去', view.button);
}

function drawResult(ctx, app, view) {
  const tier = result();
  ctx.fillStyle = tier.color;
  roundRect(ctx, app.box.left + 12, app.box.top + 128, app.box.right - app.box.left - 24, 520, 28); ctx.fill();
  ctx.fillStyle = '#fff8ee'; ctx.font = '52px ' + app.font; ctx.fillText(tier.title, view.cx, app.box.top + 196);
  ctx.font = '28px ' + app.font;
  ctx.fillText('本局 ' + game.score + '    最高 ' + Math.max(app.store.best, game.score), view.cx, app.box.top + 260);
  ctx.fillText(tier.line, view.cx, app.box.top + 316);
  game.log.forEach(function (item, i) {
    ctx.font = '24px ' + app.font;
    ctx.fillText((i + 1) + '  ' + item.wall + '  ' + item.note, view.cx, app.box.top + 360 + i * 32);
  });
  drawButton(ctx, app.font, '再打一炉', view.button);
}
function drawMini(ctx, font, label, r) {
  ctx.fillStyle = '#e36a28'; roundRect(ctx, r.x, r.y, r.w, r.h, 16); ctx.fill();
  ctx.fillStyle = '#fff6ea'; ctx.font = '26px ' + font; ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
}
function drawButton(ctx, font, label, r) {
  ctx.fillStyle = '#e36a28'; roundRect(ctx, r.x, r.y, r.w, r.h, r.h / 2); ctx.fill();
  ctx.fillStyle = '#fff6ea'; ctx.font = '40px ' + font; ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
}
