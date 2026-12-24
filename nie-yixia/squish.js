// 捏一下：揉硬块、按单子捏部位、等回弹收口。Feed 和详情共用这一局。
const ORDERS = [
  { name: '兔子', parts: [
    { id: 'earL', label: '左耳', x: -0.38, y: -0.78, big: false },
    { id: 'earR', label: '右耳', x: 0.38, y: -0.78, big: false },
  ]},
  { name: '小猪', parts: [
    { id: 'nose', label: '鼻子', x: 0, y: 0.18, big: true },
    { id: 'earL', label: '左耳', x: -0.42, y: -0.62, big: false },
    { id: 'earR', label: '右耳', x: 0.42, y: -0.62, big: false },
  ]},
  { name: '猫', parts: [
    { id: 'earL', label: '左耳', x: -0.4, y: -0.7, big: false },
    { id: 'earR', label: '右耳', x: 0.4, y: -0.7, big: false },
    { id: 'tail', label: '尾巴', x: 0.72, y: 0.28, big: true },
  ]},
  { name: '鸟', parts: [
    { id: 'wingL', label: '左翅', x: -0.7, y: 0.02, big: true },
    { id: 'wingR', label: '右翅', x: 0.7, y: 0.02, big: true },
    { id: 'beak', label: '嘴', x: 0, y: -0.12, big: false },
  ]},
];

export const game = {
  state: 'ready',
  score: 0,
  index: 0,
  phase: 'order',
  hint: '看单子，捏出四只小兽',
  newBest: false,
  lumps: [],
  misses: 0,
  cracks: 0,
  sealFails: 0,
  pulse: 0.9,
  pulseDir: -1,
  bounceLeft: 1,
  perfectSeal: 0,
  plate: [],
  made: [],
  partScore: 0,
  flash: 0,
  wobble: 0,
};

function order() {
  return ORDERS[Math.min(game.index, ORDERS.length - 1)];
}

function freshLumps() {
  return [
    { x: -0.34, y: -0.12, hard: true },
    { x: 0.3, y: 0.08, hard: true },
    { x: -0.04, y: 0.36, hard: true },
  ];
}

function beginBeast() {
  game.phase = 'order';
  game.lumps = freshLumps();
  game.misses = 0;
  game.sealFails = 0;
  game.bounceLeft = 1;
  game.pulse = 0.92;
  game.pulseDir = -1;
  game.partScore = 0;
  game.made = order().parts.map(function (part) {
    return { id: part.id, done: false, neat: false, pull: 0 };
  });
  game.hint = '第 ' + (game.index + 1) + ' 只：' + order().name + '。点一下开始揉';
}

export function start() {
  Object.assign(game, {
    state: 'play', score: 0, index: 0, cracks: 0, perfectSeal: 0, newBest: false, flash: 0,
  });
  game.plate = [];
  beginBeast();
}

function add(n) {
  game.score += n;
}

function finish(store) {
  game.state = 'over';
  game.phase = 'over';
  game.newBest = game.score > store.best;
  store.recordBest(game.score);
  game.hint = result().title;
}

function nextBeast(store, cracked) {
  if (cracked) {
    game.cracks += 1;
    game.perfectSeal = 0;
    game.plate.push({ name: order().name, cracked: true, parts: [] });
  }
  if (game.cracks >= 2 || game.index >= ORDERS.length - 1) {
    if (!cracked) game.index = ORDERS.length;
    finish(store);
    return;
  }
  game.index += 1;
  beginBeast();
}

function enterSeal() {
  game.phase = 'seal';
  game.pulse = 0.95;
  game.pulseDir = -1;
  game.hint = '等面弹回圈里，点一下收口';
}

function seat(store, perfect, half) {
  const sealGain = perfect ? 24 : (half ? 0 : 8);
  add(sealGain);
  if (perfect) {
    game.perfectSeal += 1;
    if (game.perfectSeal >= 2) add(12);
  } else {
    game.perfectSeal = 0;
  }
  if (half) game.partScore = Math.round(game.partScore * 0.5);
  game.plate.push({
    name: order().name,
    cracked: false,
    collapsed: !!half,
    parts: game.made.filter(function (p) { return p.done; }).map(function (p) { return p.id; }),
  });
  game.flash = 0.6;
  game.hint = half ? '面塌了，部位分留一半' : (perfect ? '收口正好' : '收上了');
  game.phase = 'plate';
  game.wait = 0.7;
}

export function result() {
  const s = game.score;
  if (s >= 220) return { title: '只只收口', line: '收口都赶上了。四只小兽坐得稳。', color: '#c4513a', stamp: '满' };
  if (s >= 150) return { title: '一盘坐齐', line: '四只都在，耳朵和尾巴分得清。', color: '#d9782e', stamp: '齐' };
  if (s >= 80) return { title: '捏出两只', line: '盘里有样子了，收口还可以再等半拍。', color: '#c9843a', stamp: '成' };
  return { title: '面还硬', line: '硬块还在，小兽没坐稳。再揉开一局。', color: '#8a5a4c', stamp: '硬' };
}

export function tick(dt, store) {
  game.wobble += dt * 5;
  if (game.flash > 0) game.flash -= dt;
  if (game.state !== 'play') return game.flash > 0;
  if (game.phase === 'seal') {
    game.pulse += game.pulseDir * dt * 0.55;
    if (game.pulse <= 0.42) { game.pulse = 0.42; game.pulseDir = 1; }
    if (game.pulse >= 1.02) {
      game.pulse = 1.02;
      game.pulseDir = -1;
      if (game.sealFails === 0 && game.bounceLeft <= 0) {
        seat(store, false, true);
      }
    }
  }
  if (game.phase === 'plate') {
    game.wait -= dt;
    if (game.wait <= 0) nextBeast(store, !!game.crackNow);
    game.crackNow = false;
  }
  return true;
}

function lumpPos(view, lump) {
  return { x: view.cx + lump.x * view.radius, y: view.cy + lump.y * view.radius };
}

function partPos(view, part) {
  return { x: view.cx + part.x * view.radius, y: view.cy + part.y * view.radius };
}

function hitCircle(p, x, y, r) {
  const dx = p.x - x;
  const dy = p.y - y;
  return dx * dx + dy * dy <= r * r;
}

export function layout(box) {
  const width = box.right - box.left;
  const height = box.bottom - box.top;
  const cx = (box.left + box.right) / 2;
  const radius = Math.max(92, Math.min(156, width * 0.32, height * 0.2));
  const cy = box.top + height * 0.5;
  const buttonW = Math.min(360, width - 24);
  return {
    cx: cx, cy: cy, radius: radius,
    button: { x: cx - buttonW / 2, y: Math.min(box.bottom - 128, cy + radius + 150), w: buttonW, h: 100 },
  };
}

export function inside(p, r) {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

function missPinch(store) {
  game.misses += 1;
  game.hint = '点到别处了，面扁了一下';
  if (game.misses >= 4) {
    game.hint = '这只裂开了';
    game.phase = 'plate';
    game.wait = 0.7;
    game.crackNow = true;
  }
}

function kneadAt(store, view, p) {
  let hit = false;
  game.lumps.forEach(function (lump) {
    if (!lump.hard) return;
    const pos = lumpPos(view, lump);
    if (hitCircle(p, pos.x, pos.y, 46)) {
      lump.hard = false;
      add(8);
      hit = true;
    }
  });
  if (!hit) {
    game.hint = '点硬块，把它揉软';
    return false;
  }
  if (game.lumps.every(function (lump) { return !lump.hard; })) {
    game.phase = 'pinch';
    game.hint = '按单子捏出' + order().parts.map(function (part) { return part.label; }).join('、');
  } else {
    game.hint = '还有硬块，先揉开';
  }
  return true;
}

function pinchAt(store, view, p, neat) {
  const parts = order().parts;
  let target = -1;
  parts.forEach(function (part, i) {
    if (game.made[i].done) return;
    const pos = partPos(view, part);
    if (hitCircle(p, pos.x, pos.y, part.big ? 52 : 44)) target = i;
  });
  if (target < 0) {
    missPinch(store);
    return false;
  }
  const part = parts[target];
  const hardNear = game.lumps.some(function (lump) {
    if (!lump.hard) return false;
    return Math.sign(lump.x || 0.01) === Math.sign(part.x || 0.01);
  });
  if (hardNear && Math.random() < 0.45) {
    missPinch(store);
    game.hint = '这边硬块还在，面裂了一下';
    return false;
  }
  game.made[target].done = true;
  game.made[target].neat = !!neat;
  game.made[target].pull = 1;
  add(16);
  game.partScore += 16;
  if (neat) {
    add(8);
    game.partScore += 8;
  }
  if (game.made.every(function (item) { return item.done; })) enterSeal();
  else game.hint = '接着捏还亮着的部位';
  return true;
}

function sealTap(store) {
  const inRing = game.pulse >= 0.58 && game.pulse <= 0.74;
  if (inRing) {
    seat(store, true, false);
    return true;
  }
  game.sealFails += 1;
  if (game.pulse > 0.74) {
    game.made.forEach(function (item) {
      if (item.done) item.pull = 0.5;
    });
    game.hint = '收早了，部位缩回去一半';
  } else {
    game.hint = '收晚了，面有点塌';
  }
  if (game.sealFails >= 2) seat(store, false, true);
  else {
    game.bounceLeft = 0;
    game.hint += '，再等一次回弹';
  }
  return false;
}

export function onFeedTap(store, view, p) {
  if (game.state !== 'play') {
    if (inside(p, view.button)) start();
    return;
  }
  if (game.phase === 'order') {
    game.phase = 'knead';
    game.hint = '面上有三处硬块，点中揉软';
    return;
  }
  if (game.phase === 'knead') kneadAt(store, view, p);
  else if (game.phase === 'pinch') pinchAt(store, view, p, true);
  else if (game.phase === 'seal') sealTap(store);
}

export function onDetailDown(store, view, p) {
  if (game.state !== 'play') {
    if (inside(p, view.button)) start();
    return null;
  }
  if (game.phase === 'order') {
    game.phase = 'knead';
    game.hint = '按住硬块拖开';
    return null;
  }
  if (game.phase === 'seal') {
    sealTap(store);
    return null;
  }
  if (game.phase === 'knead') {
    for (let i = 0; i < game.lumps.length; i++) {
      const lump = game.lumps[i];
      if (!lump.hard) continue;
      const pos = lumpPos(view, lump);
      if (hitCircle(p, pos.x, pos.y, 50)) return { kind: 'knead', i: i, x: p.x, y: p.y };
    }
  }
  if (game.phase === 'pinch') {
    const parts = order().parts;
    for (let i = 0; i < parts.length; i++) {
      if (game.made[i].done) continue;
      const pos = partPos(view, parts[i]);
      if (hitCircle(p, pos.x, pos.y, 50)) return { kind: 'pinch', i: i, x: p.x, y: p.y };
    }
    missPinch(store);
  }
  return { kind: 'none' };
}

export function onDetailMove(store, view, p, drag) {
  if (!drag || drag.kind === 'none') return;
  const dist = Math.hypot(p.x - drag.x, p.y - drag.y);
  if (drag.kind === 'knead' && dist > 36) {
    const lump = game.lumps[drag.i];
    if (lump && lump.hard) {
      lump.hard = false;
      add(8);
      drag.kind = 'none';
      if (game.lumps.every(function (item) { return !item.hard; })) {
        game.phase = 'pinch';
        game.hint = '按住亮起的位置向外拉';
      }
    }
  }
  if (drag.kind === 'pinch') {
    game.made[drag.i].pull = Math.min(1, dist / 70);
    if (dist >= 64) {
      pinchAt(store, view, partPos(view, order().parts[drag.i]), dist < 92);
      drag.kind = 'none';
    }
  }
}

export function onDetailUp() {}

export function onDetailPinch(store, view, pinch) {
  if (game.state !== 'play' || pinch.done || !pinch.start) return;
  const scale = pinch.gap / pinch.start;
  if (game.phase === 'knead' && scale < 0.82) {
    const lump = game.lumps.find(function (item) { return item.hard; });
    if (!lump) return;
    lump.hard = false;
    add(8);
    pinch.done = true;
    game.hint = game.lumps.every(function (item) { return !item.hard; }) ? '双指合拢，硬块揉开了' : '再合拢一次，揉开下一块';
    if (game.lumps.every(function (item) { return !item.hard; })) {
      game.phase = 'pinch';
      game.hint = '双指合拢，再慢慢拉开，捏出部位';
    }
    return;
  }
  if (game.phase === 'pinch' && scale > 1.22) {
    const i = game.made.findIndex(function (item) { return !item.done; });
    if (i < 0) return;
    pinch.done = true;
    pinchAt(store, view, partPos(view, order().parts[i]), true);
    if (game.phase === 'pinch') game.hint = '双指合拢，再慢慢拉开';
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawBackground(ctx, canvas) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#f6e6d4';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#efd3bb';
  ctx.fillRect(0, Math.floor(canvas.height * 0.62), canvas.width, Math.ceil(canvas.height * 0.38));
}

export function drawScene(ctx, app, detail) {
  drawBackground(ctx, app.canvas);
  if (!app.box) return;
  const view = layout(app.box);
  app.applyDesignTransform(ctx);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#5c3a32';
  ctx.font = '52px ' + app.font;
  ctx.fillText(game.state === 'ready' ? '捏一下' : String(game.score), view.cx, app.box.top + 46);
  ctx.font = '28px ' + app.font;
  ctx.fillStyle = '#8a5a4c';
  const hud = game.state === 'play'
    ? '第 ' + Math.min(4, game.index + 1) + '/4 只    裂开 ' + game.cracks + '    最高 ' + app.store.best
    : '最高 ' + app.store.best;
  ctx.fillText(hud, view.cx, app.box.top + 100);

  if (game.state === 'over') {
    drawResult(ctx, app, view);
    return;
  }

  ctx.fillStyle = '#fff8f0';
  roundRect(ctx, view.cx - 210, app.box.top + 124, 420, 70, 16);
  ctx.fill();
  ctx.fillStyle = '#6d463c';
  ctx.font = '26px ' + app.font;
  const slip = game.state === 'play'
    ? order().name + '：' + order().parts.map(function (part) { return part.label; }).join('、')
    : '一局捏四只：兔子、小猪、猫、鸟';
  ctx.fillText(slip, view.cx, app.box.top + 159);

  const squash = game.phase === 'seal' ? game.pulse : 0.86;
  const rx = view.radius * squash;
  const ry = view.radius * (1.05 - squash * 0.18);
  ctx.fillStyle = 'rgba(120,64,48,0.12)';
  ctx.beginPath();
  ctx.ellipse(view.cx, view.cy + ry * 0.8, rx * 0.7, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = game.phase === 'plate' && game.plate.length && game.plate[game.plate.length - 1].cracked ? '#d7b2a4' : '#f0b39a';
  ctx.beginPath();
  ctx.ellipse(view.cx, view.cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  if (game.state === 'play') {
    game.lumps.forEach(function (lump) {
      if (!lump.hard) return;
      const pos = lumpPos(view, lump);
      ctx.fillStyle = '#c47a62';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 22, 0, Math.PI * 2);
      ctx.fill();
    });
    order().parts.forEach(function (part, i) {
      const pos = partPos(view, part);
      const made = game.made[i];
      if (game.phase === 'pinch' || (made && made.done)) {
        ctx.fillStyle = made && made.done ? '#e08970' : '#ffe0b0';
        const grow = made ? 16 + made.pull * 18 : 16;
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y, grow, grow * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#6d463c';
        ctx.font = '22px ' + app.font;
        ctx.fillText(part.label, pos.x, pos.y - 28);
      }
    });
    if (game.phase === 'seal') {
      ctx.strokeStyle = '#e0a24a';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(view.cx, view.cy, view.radius * 0.66, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  game.plate.forEach(function (item, i) {
    const x = view.cx - 150 + i * 100;
    const y = view.button.y - 78;
    ctx.fillStyle = item.cracked ? '#e7d2c8' : '#f3c2ae';
    ctx.beginPath();
    ctx.ellipse(x, y, 34, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6d463c';
    ctx.font = '20px ' + app.font;
    ctx.fillText(item.cracked ? '裂' : item.name, x, y + 40);
  });

  ctx.fillStyle = '#6d463c';
  ctx.font = '28px ' + app.font;
  ctx.fillText(game.hint, view.cx, view.button.y - 28);
  if (game.state !== 'play') drawButton(ctx, app.font, '开始捏', view.button);
  else if (detail && (game.phase === 'knead' || game.phase === 'pinch')) {
    ctx.font = '24px ' + app.font;
    ctx.fillText(game.phase === 'knead' ? '按住硬块拖开，或双指合拢揉开' : '双指合拢，再慢慢拉开', view.cx, view.button.y - 64);
  }
}

function drawResult(ctx, app, view) {
  const tier = result();
  ctx.fillStyle = tier.color;
  roundRect(ctx, app.box.left + 12, app.box.top + 130, app.box.right - app.box.left - 24, 520, 28);
  ctx.fill();
  ctx.fillStyle = '#fff8ee';
  ctx.font = '56px ' + app.font;
  ctx.fillText(tier.title, view.cx, app.box.top + 200);
  ctx.font = '30px ' + app.font;
  ctx.fillText('本局 ' + game.score + '    最高 ' + Math.max(app.store.best, game.score), view.cx, app.box.top + 270);
  ctx.font = '26px ' + app.font;
  wrapText(ctx, tier.line, view.cx, app.box.top + 330, 420, 36);
  ctx.font = '28px ' + app.font;
  ctx.fillText('裂开 ' + game.cracks + ' 只', view.cx, app.box.top + 420);
  game.plate.forEach(function (item, i) {
    const x = view.cx - 150 + (i % 4) * 100;
    ctx.fillStyle = item.cracked ? 'rgba(255,255,255,0.25)' : '#ffe1d2';
    ctx.beginPath();
    ctx.ellipse(x, app.box.top + 500, game.score >= 220 ? 40 : 30, game.score >= 220 ? 32 : 24, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.strokeStyle = '#ffe1b0';
  ctx.lineWidth = 4;
  ctx.strokeRect(view.cx + 120, app.box.top + 168, 64, 64);
  ctx.fillStyle = '#ffe1b0';
  ctx.font = '36px ' + app.font;
  ctx.fillText(tier.stamp, view.cx + 152, app.box.top + 200);
  drawButton(ctx, app.font, '再来一局', view.button);
}

function wrapText(ctx, text, x, y, max, lh) {
  ctx.fillText(text, x, y);
}

export function drawButton(ctx, font, label, r) {
  ctx.fillStyle = '#e85d4c';
  roundRect(ctx, r.x, r.y, r.w, r.h, r.h / 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '40px ' + font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
}
