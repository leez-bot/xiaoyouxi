// 画糖画：熬糖离火、起稿、走线、趁热揭画。一局三幅。
const PATTERNS = [
  { name: '糖鱼', points: [[0.22, 0.55], [0.4, 0.36], [0.62, 0.38], [0.76, 0.54], [0.58, 0.68], [0.36, 0.66], [0.22, 0.55]] },
  { name: '糖鸟', points: [[0.26, 0.62], [0.38, 0.4], [0.54, 0.32], [0.7, 0.42], [0.64, 0.58], [0.46, 0.64], [0.34, 0.5], [0.52, 0.46], [0.6, 0.34]] },
  { name: '糖花', points: [[0.5, 0.26], [0.68, 0.38], [0.64, 0.6], [0.4, 0.64], [0.3, 0.42], [0.5, 0.26], [0.5, 0.48], [0.62, 0.5], [0.5, 0.74]] },
];

export const game = {
  state: 'ready', score: 0, pattern: 0, phase: 'cook', color: 0, heat: 1, next: 1,
  hint: '看糖色，走到合适一段再离火', newBest: false, breaks: 0, since: 0, quality: 1,
  segs: [], peeled: [], wait: 0, trail: [],
};

function current() { return PATTERNS[Math.min(game.pattern, PATTERNS.length - 1)]; }

function resetDraw() {
  game.next = 1;
  game.since = 0;
  game.breaks = 0;
  game.heat = 1;
  game.segs = current().points.slice(1).map(function () { return { done: false, half: false }; });
  game.trail = [];
}

export function start() {
  Object.assign(game, { state: 'play', score: 0, pattern: 0, phase: 'cook', color: 0, newBest: false, quality: 1, hint: '糖色从浅黄走向琥珀，点离火' });
  game.peeled = [];
  resetDraw();
}

function finish(store) {
  game.state = 'over';
  game.phase = 'over';
  game.newBest = game.score > store.best;
  store.recordBest(game.score);
}

export function result() {
  const s = game.score;
  const intact = game.peeled.length === 3 && game.peeled.every(function (p) { return p.ok; });
  if (s >= 220 && intact) return { title: '边角完整', line: '三幅都没有缺角。鱼、鸟、花并排。', color: '#c45c28', stamp: '全' };
  if (s >= 220) return { title: '边角完整', line: '三幅都揭下来了。', color: '#c45c28', stamp: '全' };
  if (s >= 150) return { title: '三幅趁热', line: '鱼、鸟、花都揭下来了。', color: '#d9782e', stamp: '热' };
  if (s >= 80) return { title: '揭下两幅', line: '竹签上有画了，断线还可以少一点。', color: '#c9843a', stamp: '揭' };
  return { title: '糖色不对', line: '线没挂住。下一幅先看糖色再离火。', color: '#6a3a24', stamp: '色' };
}

function lineScore() {
  return Math.round(10 * game.quality);
}

export function tick(dt, store) {
  if (game.state !== 'play') return false;
  if (game.phase === 'cook') {
    game.color = Math.min(1, game.color + dt * 0.18);
    return true;
  }
  if (game.phase === 'draw' || game.phase === 'start' || game.phase === 'peel') {
    game.heat = Math.max(0, game.heat - dt * 0.045);
    game.since += dt;
    if (game.phase === 'draw' && game.since > 2.4 && game.next < current().points.length) {
      const i = game.next - 1;
      if (game.segs[i] && !game.segs[i].done) {
        game.segs[i].half = true;
        game.breaks += 1;
        game.since = 0;
        game.hint = '糖凉了，这一段断开，可重走';
        if (game.breaks >= 3) {
          game.phase = 'peel';
          game.hint = '断了三次，提前揭画';
        }
      }
    }
    return true;
  }
  if (game.phase === 'show') {
    game.wait -= dt;
    if (game.wait <= 0) {
      game.pattern += 1;
      if (game.pattern >= PATTERNS.length) finish(store);
      else {
        game.phase = 'cook'; game.color = 0; game.quality = 1;
        resetDraw();
        game.hint = '下一幅：' + current().name + '，先熬糖';
      }
    }
    return true;
  }
  return true;
}

export function board(box) {
  const width = box.right - box.left;
  const buttonW = Math.min(340, width - 24);
  const buttonY = box.bottom - 124;
  const y = box.top + 150;
  const size = Math.max(220, Math.min(width - 16, buttonY - 70 - y));
  const x = (box.left + box.right) / 2 - size / 2;
  return { x: x, y: y, size: size, cx: (box.left + box.right) / 2, button: { x: (box.left + box.right) / 2 - buttonW / 2, y: buttonY, w: buttonW, h: 96 } };
}
export function layout(box) { return board(box); }

export function pointAt(view, i) {
  const p = current().points[i];
  return { x: view.x + p[0] * view.size, y: view.y + p[1] * view.size };
}
export function inside(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

function leaveFire() {
  if (game.color >= 0.46 && game.color <= 0.64) {
    game.score += 20; game.quality = 1; game.hint = '离火正好，点第一个糖点起稿';
  } else if (game.color < 0.46) {
    game.quality = 0.8; game.hint = '糖稀了，线容易挂不住';
  } else {
    game.quality = 0.8; game.hint = '糖老了，线一拖就容易断';
  }
  game.phase = 'start';
  game.heat = 1;
}

function tapNode(store, view, p) {
  const idx = game.phase === 'start' ? 0 : game.next;
  if (idx >= current().points.length) return;
  const node = pointAt(view, idx);
  if (Math.hypot(p.x - node.x, p.y - node.y) > 48) {
    game.hint = '点亮着的糖点';
    game.since += 0.2;
    return;
  }
  game.trail.push(node);
  if (game.phase === 'start') {
    game.phase = 'draw';
    game.next = 1;
    game.since = 0;
    game.hint = current().name + ' 按顺序点下一个糖点';
    return;
  }
  const seg = game.segs[game.next - 1];
  const gain = seg.half ? Math.round(lineScore() / 2) : lineScore();
  game.score += gain;
  seg.done = true;
  game.next += 1;
  game.since = 0;
  if (game.next >= current().points.length) {
    game.score += 24;
    game.phase = 'peel';
    game.hint = '轮廓走完，热气还在时点揭起来';
  } else game.hint = current().name + '  ' + game.next + '/' + current().points.length;
}

function peel(store, ok) {
  if (ok && game.heat > 0.18) {
    game.score += 20;
    game.peeled.push({ name: current().name, ok: true });
    game.hint = '趁热揭起来了';
  } else {
    game.peeled.push({ name: current().name, ok: false });
    game.hint = game.heat <= 0.18 ? '揭晚了，边角缺一块' : '揭早了，边角缺一块';
  }
  game.phase = 'show';
  game.wait = 0.7;
}

export function onFeedTap(store, view, p) {
  if (game.state !== 'play') { if (inside(p, view.button)) start(); return; }
  if (game.phase === 'cook' && inside(p, view.button)) { leaveFire(); return; }
  if (game.phase === 'peel' && inside(p, view.button)) { peel(store, true); return; }
  if (game.phase === 'start' || game.phase === 'draw') tapNode(store, view, p);
}

export function onDetailDown(store, view, p) {
  if (game.state !== 'play') { if (inside(p, view.button)) start(); return null; }
  if (game.phase === 'cook' && inside(p, view.button)) { leaveFire(); return null; }
  if (game.phase === 'peel') return { kind: 'peel', y: p.y };
  if (game.phase === 'start') { tapNode(store, view, p); return { kind: 'draw' }; }
  if (game.phase === 'draw') return { kind: 'draw' };
  return { kind: 'none' };
}

export function onDetailMove(store, view, p, drag) {
  if (!drag) return;
  if (drag.kind === 'draw' && game.phase === 'draw') {
    const last = game.trail[game.trail.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 8) game.trail.push({ x: p.x, y: p.y });
    const node = pointAt(view, game.next);
    if (Math.hypot(p.x - node.x, p.y - node.y) <= 40) tapNode(store, view, node);
    const prev = pointAt(view, Math.max(0, game.next - 1));
    const far = Math.hypot(p.x - (prev.x + node.x) / 2, p.y - (prev.y + node.y) / 2);
    if (far > view.size * 0.28) {
      const i = game.next - 1;
      if (game.segs[i] && !game.segs[i].half) {
        game.segs[i].half = true; game.breaks += 1; game.hint = '拖出轮廓太远，这一段断开';
      }
    }
  }
}

export function onDetailUp(store, view, p, drag) {
  if (drag && drag.kind === 'peel' && game.phase === 'peel') {
    peel(store, drag.y - p.y > 50);
  }
}

export function onDetailPinch(store, view, pinch) {
  if (game.state !== 'play' || pinch.done || !pinch.start) return;
  const scale = pinch.gap / pinch.start;
  if (game.phase === 'peel' && scale < 0.84) {
    pinch.done = true;
    peel(store, true);
    return;
  }
  if (game.phase === 'draw' && scale > 1.2) {
    const node = pointAt(view, game.next);
    pinch.done = true;
    tapNode(store, view, node);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export function drawScene(ctx, app, detail) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#6b3e24'; ctx.fillRect(0, 0, app.canvas.width, app.canvas.height);
  if (!app.box) return;
  const view = board(app.box);
  app.applyDesignTransform(ctx);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff4dc'; ctx.font = '50px ' + app.font;
  ctx.fillText(game.state === 'ready' ? '画糖画' : String(game.score), view.cx, app.box.top + 44);
  ctx.font = '26px ' + app.font; ctx.fillStyle = '#f3d2a4';
  ctx.fillText(game.state === 'play' ? (current().name + '    第 ' + (game.pattern + 1) + '/3 幅    最高 ' + app.store.best) : ('最高 ' + app.store.best), view.cx, app.box.top + 96);
  if (game.state === 'over') { drawResult(ctx, app, view); return; }

  if (game.phase === 'cook') {
    ctx.fillStyle = '#3a2418'; roundRect(ctx, view.x, view.y + 40, view.size, 36, 12); ctx.fill();
    const col = game.color < 0.46 ? '#f0d48a' : game.color < 0.64 ? '#d7923a' : '#8a4a1c';
    ctx.fillStyle = col; ctx.fillRect(view.x, view.y + 40, view.size * game.color, 36);
    ctx.fillStyle = '#3d6b3a'; ctx.fillRect(view.x + view.size * 0.46, view.y + 40, view.size * 0.18, 36);
  } else {
    ctx.fillStyle = '#c9843e'; roundRect(ctx, view.x, view.y, view.size, view.size, 28); ctx.fill();
    ctx.fillStyle = '#e0a45a'; roundRect(ctx, view.x + 16, view.y + 16, view.size - 32, view.size - 32, 20); ctx.fill();
    const pts = current().points;
    ctx.strokeStyle = 'rgba(120,62,24,0.35)'; ctx.lineWidth = 4; ctx.beginPath();
    pts.forEach(function (_, i) { const q = pointAt(view, i); if (i === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y); });
    ctx.stroke();
    if (game.trail.length > 1) {
      ctx.strokeStyle = '#f6d48a'; ctx.lineWidth = 10; ctx.lineCap = 'round'; ctx.beginPath();
      game.trail.forEach(function (q, i) { if (i === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y); });
      ctx.stroke();
    }
    pts.forEach(function (_, i) {
      const q = pointAt(view, i);
      const lit = game.state === 'play' && ((game.phase === 'start' && i === 0) || (game.phase === 'draw' && i === game.next));
      ctx.fillStyle = lit ? '#fff4c8' : '#8a4e28';
      ctx.beginPath(); ctx.arc(q.x, q.y, lit ? 20 : 14, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = 'rgba(255,240,200,' + (0.15 + game.heat * 0.35) + ')';
    ctx.fillRect(view.x, view.y, view.size, 18);
  }
  ctx.fillStyle = '#fff4dc'; ctx.font = '28px ' + app.font;
  ctx.fillText(game.hint, view.cx, view.button.y - 28);
  if (game.state !== 'play') drawButton(ctx, app.font, '开始画糖', view.button);
  else if (game.phase === 'cook') drawButton(ctx, app.font, '离火', view.button);
  else if (game.phase === 'peel') drawButton(ctx, app.font, detail ? '向上拖揭起' : '揭起来', view.button);
}

function drawResult(ctx, app, view) {
  const tier = result();
  ctx.fillStyle = tier.color;
  roundRect(ctx, app.box.left + 12, app.box.top + 128, app.box.right - app.box.left - 24, 500, 28); ctx.fill();
  ctx.fillStyle = '#fff8ee'; ctx.font = '52px ' + app.font; ctx.fillText(tier.title, view.cx, app.box.top + 200);
  ctx.font = '28px ' + app.font;
  ctx.fillText('本局 ' + game.score + '    最高 ' + Math.max(app.store.best, game.score), view.cx, app.box.top + 270);
  ctx.fillText(tier.line, view.cx, app.box.top + 330);
  const broken = game.peeled.filter(function (p) { return !p.ok; }).length;
  ctx.fillText('缺角 ' + broken + ' 幅', view.cx, app.box.top + 390);
  game.peeled.forEach(function (item, i) {
    ctx.fillStyle = item.ok ? '#f6d48a' : '#c4a078';
    roundRect(ctx, view.cx - 180 + i * 120, app.box.top + 430, 100, 80, 12); ctx.fill();
  });
  drawButton(ctx, app.font, '再画一轮', view.button);
}
function drawButton(ctx, font, label, r) {
  ctx.fillStyle = '#c45c28'; roundRect(ctx, r.x, r.y, r.w, r.h, r.h / 2); ctx.fill();
  ctx.fillStyle = '#fff8ee'; ctx.font = '40px ' + font; ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
}
