// 吹糖人：舀糖、吹泡、封口、捏形、插签。一锅四只。
const FIGURES = [
  { name: '小鸡', parts: [{ id: 'beak', label: '嘴', x: 0, y: 0.42 }], ideal: 2, target: 0.58 },
  { name: '小猴', parts: [{ id: 'earL', label: '左耳', x: -0.7, y: -0.1 }, { id: 'earR', label: '右耳', x: 0.7, y: -0.1 }], ideal: 2, target: 0.66 },
  { name: '娃娃', parts: [{ id: 'bun', label: '发髻', x: 0, y: -0.72 }], ideal: 3, target: 0.74 },
  { name: '小兔', parts: [{ id: 'earL', label: '左耳', x: -0.28, y: -0.78 }, { id: 'earR', label: '右耳', x: 0.28, y: -0.78 }], ideal: 3, target: 0.8 },
];

export const game = {
  state: 'ready', score: 0, index: 0, bursts: 0, phase: 'scoop',
  sugar: 0, size: 0.22, hint: '一锅四只，先舀糖', newBest: false,
  shaped: [], stickX: 0, stickT: 0, wait: 0, stand: [], lastGain: 0, holdStick: false,
};

function fig() { return FIGURES[Math.min(game.index, FIGURES.length - 1)]; }

function begin() {
  game.phase = 'scoop';
  game.sugar = 0;
  game.size = 0.2;
  game.shaped = fig().parts.map(function () { return { done: false, skew: false, pull: 0 }; });
  game.stickT = 0;
  game.hint = '第 ' + (game.index + 1) + ' 只' + fig().name + '，点勺子加糖';
}

export function start() {
  Object.assign(game, { state: 'play', score: 0, index: 0, bursts: 0, newBest: false, lastGain: 0, holdStick: false });
  game.stand = [];
  begin();
}

function finish(store) {
  game.state = 'over';
  game.phase = 'over';
  game.newBest = game.score > store.best;
  store.recordBest(game.score);
}

function afterOne(store, burst) {
  game.stand.push({ name: fig().name, burst: !!burst, tilt: game.phase === 'tilt', parts: game.shaped.filter(function (s) { return s.done; }).length });
  if (burst) game.bursts += 1;
  if (game.bursts >= 2 || game.index >= FIGURES.length - 1) finish(store);
  else { game.index += 1; begin(); }
}

export function result() {
  const s = game.score;
  if (s >= 250) return { title: '签子站齐', line: '四只都立住了。嘴和耳朵都在。', color: '#c45c28', stamp: '齐' };
  if (s >= 170) return { title: '一锅成形', line: '四只都做过了，嘴和耳朵能认出来。', color: '#d9782e', stamp: '成' };
  if (s >= 90) return { title: '立住两只', line: '签子上有糖人了，封口还可以再贴圈。', color: '#c9843a', stamp: '立' };
  return { title: '糖还稀', line: '有的泡没立住。下一锅先少舀一点。', color: '#8a4a32', stamp: '稀' };
}

export function tick(dt, store) {
  if (game.state !== 'play') return false;
  game.stickX = Math.sin(performance.now() / 280) * 70;
  if (game.phase === 'blow') {
    const grow = 0.18 + game.sugar * 0.05 + game.index * 0.015;
    game.size += grow * dt;
    const sink = game.sugar >= 3 ? 0.012 : 0;
    game.size += sink * dt * 4;
    if (game.size >= fig().target + 0.16) {
      game.hint = '吹破了';
      game.phase = 'pause';
      game.wait = 0.7;
      game.burstNow = true;
    }
    return true;
  }
  if (game.phase === 'stick') {
    game.stickT += dt;
    if (game.stickT >= 2) {
      game.phase = 'tilt';
      game.hint = '糖人歪倒了';
      game.wait = 0.7;
      game.phaseWait = 'tilt';
    }
    return true;
  }
  if (game.phase === 'pause' || game.phase === 'tilt' || game.phaseWait) {
    game.wait -= dt;
    if (game.wait <= 0) {
      const burst = !!game.burstNow;
      game.burstNow = false;
      game.phaseWait = '';
      afterOne(store, burst);
    }
    return true;
  }
  return true;
}

export function layout(box) {
  const width = box.right - box.left;
  const height = box.bottom - box.top;
  const cx = (box.left + box.right) / 2;
  const radius = Math.max(90, Math.min(140, width * 0.3, height * 0.18));
  const cy = box.top + height * 0.46;
  const buttonW = Math.min(340, width - 24);
  return {
    cx: cx, cy: cy, radius: radius,
    ladle: { x: box.left + 16, y: box.bottom - 250, w: 150, h: 88 },
    blow: { x: cx - 80, y: box.bottom - 250, w: 160, h: 88 },
    button: { x: cx - buttonW / 2, y: Math.min(box.bottom - 128, box.bottom - 128), w: buttonW, h: 100 },
  };
}

export function inside(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

function hitBlob(view, p) {
  const r = view.radius * Math.max(0.4, game.size);
  return Math.hypot(p.x - view.cx, p.y - (view.cy - 8)) <= r + 24;
}

function partPos(view, part) {
  const r = view.radius * Math.max(0.5, game.size);
  return { x: view.cx + part.x * r, y: view.cy - 8 + part.y * r };
}

function seal(store) {
  const err = Math.abs(game.size - fig().target);
  const gain = Math.max(0, Math.round(40 - err * 140));
  game.score += gain;
  game.lastGain = gain;
  if (game.sugar === fig().ideal) game.score += 10;
  if (game.size < fig().target - 0.08) game.hint = '封早了，泡偏小';
  else game.hint = gain >= 30 ? '封口正好' : '封口偏了';
  game.phase = 'shape';
  game.hint += '，点亮起的地方捏形';
}

function shapeAt(store, view, p, neat) {
  let idx = -1;
  fig().parts.forEach(function (part, i) {
    if (game.shaped[i].done) return;
    const pos = partPos(view, part);
    if (Math.hypot(p.x - pos.x, p.y - pos.y) <= 48) idx = i;
  });
  if (idx < 0) {
    const open = game.shaped.findIndex(function (s) { return !s.done; });
    if (open >= 0) {
      game.shaped[open].skew = true;
      game.hint = '点偏了，糖丝歪在一边';
    }
    return;
  }
  game.shaped[idx].done = true;
  game.shaped[idx].pull = 1;
  if (neat) game.score += 18;
  else game.score += 10;
  if (game.shaped.every(function (s) { return s.done; })) {
    game.phase = 'stick';
    game.stickT = 0;
    game.hint = '糖还软，点中晃着的签子';
  } else game.hint = '还有地方要捏';
}

function stickTap(store, view, p) {
  const x = view.cx + game.stickX;
  const y = view.cy + view.radius + 70;
  if (Math.hypot(p.x - x, p.y - y) <= 54 && Math.abs(game.stickX) < 36) {
    game.score += 20;
    game.phase = 'pause';
    game.wait = 0.65;
    game.hint = '糖人立住了';
  } else game.hint = '签子还在晃，等它到中间';
}

export function onFeedTap(store, view, p) {
  if (game.state !== 'play') { if (inside(p, view.button)) start(); return; }
  if (game.phase === 'scoop') {
    if (inside(p, view.ladle) && game.sugar < 3) {
      game.sugar += 1;
      game.hint = '糖量 ' + game.sugar + ' 档，合适就点开吹';
    } else if (inside(p, view.blow) && game.sugar > 0) {
      game.phase = 'blow';
      game.hint = '鼓到金圈时点糖泡封口';
    }
    return;
  }
  if (game.phase === 'blow' && hitBlob(view, p)) seal(store);
  else if (game.phase === 'shape') shapeAt(store, view, p, true);
  else if (game.phase === 'stick') stickTap(store, view, p);
}

export function onDetailDown(store, view, p) {
  if (game.state !== 'play') { if (inside(p, view.button)) start(); return null; }
  if (game.phase === 'scoop' || game.phase === 'blow') { onFeedTap(store, view, p); return null; }
  if (game.phase === 'shape') {
    for (let i = 0; i < fig().parts.length; i++) {
      if (game.shaped[i].done) continue;
      const pos = partPos(view, fig().parts[i]);
      if (Math.hypot(p.x - pos.x, p.y - pos.y) <= 52) return { kind: 'shape', i: i, x: p.x, y: p.y };
    }
    shapeAt(store, view, p, false);
  }
  if (game.phase === 'stick') {
    const x = view.cx + game.stickX;
    const y = view.cy + view.radius + 70;
    if (Math.hypot(p.x - x, p.y - y) <= 60) { game.holdStick = true; return { kind: 'stick' }; }
  }
  return { kind: 'none' };
}

export function onDetailMove(store, view, p, drag) {
  if (!drag) return;
  if (drag.kind === 'shape') {
    const dist = Math.hypot(p.x - drag.x, p.y - drag.y);
    game.shaped[drag.i].pull = Math.min(1, dist / 64);
    if (dist >= 58) {
      game.shaped[drag.i].done = true;
      game.score += dist < 96 ? 18 : 10;
      drag.kind = 'none';
      if (game.shaped.every(function (s) { return s.done; })) {
        game.phase = 'stick'; game.stickT = 0; game.hint = '按住签子，晃稳再松手';
      }
    }
  }
}

export function onDetailPinch(store, view, pinch) {
  if (game.state !== 'play' || pinch.done || !pinch.start) return;
  const scale = pinch.gap / pinch.start;
  if (game.phase === 'shape' && scale > 1.2) {
    const i = game.shaped.findIndex(function (item) { return !item.done; });
    if (i < 0) return;
    pinch.done = true;
    game.shaped[i].done = true;
    game.shaped[i].pull = 1;
    game.score += 18;
    if (game.shaped.every(function (s) { return s.done; })) {
      game.phase = 'stick';
      game.stickT = 0;
      game.hint = '按住签子，晃稳再松手';
    } else game.hint = '双指合拢，再慢慢拉开';
  }
}

export function onDetailUp(store, view, p, drag) {
  if (drag && drag.kind === 'stick' && game.phase === 'stick') {
    game.holdStick = false;
    if (Math.abs(game.stickX) < 28) {
      game.score += 20;
      game.phase = 'pause';
      game.wait = 0.65;
      game.hint = '糖人立住了';
    } else game.hint = '松早了，签子还在晃';
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export function drawScene(ctx, app, detail) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#3a2418'; ctx.fillRect(0, 0, app.canvas.width, app.canvas.height);
  ctx.fillStyle = '#5a3424'; ctx.fillRect(0, Math.floor(app.canvas.height * 0.7), app.canvas.width, Math.ceil(app.canvas.height * 0.3));
  if (!app.box) return;
  const view = layout(app.box);
  app.applyDesignTransform(ctx);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe7c2'; ctx.font = '50px ' + app.font;
  ctx.fillText(game.state === 'ready' ? '吹糖人' : String(game.score), view.cx, app.box.top + 46);
  ctx.font = '26px ' + app.font; ctx.fillStyle = '#f0c48a';
  ctx.fillText(game.state === 'play' ? ('第 ' + (game.index + 1) + '/4 只    吹破 ' + game.bursts + '/2    最高 ' + app.store.best) : ('最高 ' + app.store.best), view.cx, app.box.top + 98);

  if (game.state === 'over') { drawResult(ctx, app, view); return; }

  const r = view.radius * Math.max(0.28, game.size);
  ctx.strokeStyle = '#e7c39a'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(view.cx, view.cy + r); ctx.lineTo(view.cx, view.cy + r + 150); ctx.stroke();
  if (game.phase === 'blow') {
    ctx.strokeStyle = '#ffd678'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(view.cx, view.cy - 8, view.radius * fig().target, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = game.burstNow ? '#a85a3a' : '#f0b15a';
  ctx.beginPath(); ctx.ellipse(view.cx, view.cy - 8, r * 0.92, r, 0, 0, Math.PI * 2); ctx.fill();
  if (game.state === 'play') {
    fig().parts.forEach(function (part, i) {
      if (game.phase !== 'shape' && !(game.shaped[i] && game.shaped[i].done)) return;
      const pos = partPos(view, part);
      ctx.fillStyle = game.shaped[i].done ? '#e39a45' : '#ffe7a8';
      ctx.beginPath(); ctx.ellipse(pos.x, pos.y, 18 + game.shaped[i].pull * 16, 14, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3a2418'; ctx.font = '22px ' + app.font; ctx.fillText(part.label, pos.x, pos.y - 26);
    });
  }
  if (game.phase === 'stick') {
    ctx.fillStyle = '#f3e0c0';
    ctx.fillRect(view.cx + game.stickX - 6, view.cy + view.radius + 20, 12, 90);
  }
  if (game.phase === 'scoop' && game.state === 'play') {
    drawMini(ctx, app.font, '加糖 ' + game.sugar, view.ladle);
    drawMini(ctx, app.font, '开吹', view.blow);
  }
  game.stand.forEach(function (item, i) {
    ctx.fillStyle = item.burst ? '#8a5a40' : '#f0b15a';
    ctx.beginPath(); ctx.ellipse(view.cx - 150 + i * 100, view.button.y - 70, 28, item.tilt ? 18 : 32, item.tilt ? 0.4 : 0, 0, Math.PI * 2); ctx.fill();
  });
  ctx.fillStyle = '#ffe7c2'; ctx.font = '28px ' + app.font;
  ctx.fillText(game.hint, view.cx, game.phase === 'scoop' ? view.ladle.y - 28 : view.button.y - 28);
  if (game.state !== 'play') drawButton(ctx, app.font, '开始吹糖', view.button);
  else if (detail && game.phase === 'shape') { ctx.font = '24px ' + app.font; ctx.fillText('按住亮处向外拉到轮廓', view.cx, view.button.y - 62); }
}

function drawResult(ctx, app, view) {
  const tier = result();
  ctx.fillStyle = tier.color;
  roundRect(ctx, app.box.left + 12, app.box.top + 128, app.box.right - app.box.left - 24, 500, 28); ctx.fill();
  ctx.fillStyle = '#fff8ee'; ctx.font = '54px ' + app.font; ctx.fillText(tier.title, view.cx, app.box.top + 200);
  ctx.font = '28px ' + app.font;
  ctx.fillText('本局 ' + game.score + '    最高 ' + Math.max(app.store.best, game.score), view.cx, app.box.top + 270);
  ctx.fillText(tier.line, view.cx, app.box.top + 330);
  ctx.fillText('吹破 ' + game.bursts + ' 只', view.cx, app.box.top + 390);
  game.stand.forEach(function (item, i) {
    ctx.fillStyle = item.burst ? 'rgba(255,255,255,0.25)' : '#ffd9a0';
    ctx.beginPath(); ctx.ellipse(view.cx - 150 + i * 100, app.box.top + 480, 30, game.score >= 250 ? 40 : 32, 0, 0, Math.PI * 2); ctx.fill();
  });
  ctx.fillText(tier.stamp, view.cx + 160, app.box.top + 200);
  drawButton(ctx, app.font, '再吹一锅', view.button);
}

function drawMini(ctx, font, label, r) {
  ctx.fillStyle = '#d9782e'; roundRect(ctx, r.x, r.y, r.w, r.h, 20); ctx.fill();
  ctx.fillStyle = '#fff8ee'; ctx.font = '28px ' + font; ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
}
function drawButton(ctx, font, label, r) {
  ctx.fillStyle = '#d9782e'; roundRect(ctx, r.x, r.y, r.w, r.h, r.h / 2); ctx.fill();
  ctx.fillStyle = '#fff8ee'; ctx.font = '40px ' + font; ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
}
