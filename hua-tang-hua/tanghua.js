// 画糖画：铜板上按顺序点出糖点。详情页可以拖着画出糖丝。
const PATTERNS = [
  {
    name: '糖鱼',
    points: [[0.22, 0.55], [0.38, 0.38], [0.58, 0.34], [0.74, 0.48], [0.58, 0.64], [0.38, 0.66], [0.22, 0.55], [0.12, 0.42], [0.12, 0.68]],
  },
  {
    name: '糖鸟',
    points: [[0.28, 0.62], [0.4, 0.42], [0.56, 0.34], [0.7, 0.46], [0.62, 0.6], [0.46, 0.66], [0.34, 0.5], [0.52, 0.48]],
  },
  {
    name: '糖花',
    points: [[0.5, 0.28], [0.68, 0.4], [0.62, 0.62], [0.38, 0.62], [0.32, 0.4], [0.5, 0.28], [0.5, 0.48], [0.5, 0.72]],
  },
];

export const game = {
  state: 'ready',
  score: 0,
  pattern: 0,
  next: 0,
  hint: '按顺序点亮糖点',
  newBest: false,
  trail: [],
  covered: [],
};

export function start() {
  Object.assign(game, { state: 'play', score: 0, pattern: 0, next: 0, newBest: false, hint: '按顺序点亮糖点' });
  game.trail = [];
  resetCover();
}

function resetCover() {
  game.covered = PATTERNS[game.pattern].points.map(function () { return false; });
  game.next = 0;
  game.trail = [];
}

function finish(store) {
  game.state = 'over';
  game.newBest = game.score > store.best;
  store.recordBest(game.score);
  game.hint = game.newBest ? '新纪录' : '三幅画完了';
}

function advance(store) {
  game.pattern += 1;
  if (game.pattern >= PATTERNS.length) finish(store);
  else {
    resetCover();
    game.hint = '下一幅：' + PATTERNS[game.pattern].name;
  }
}

export function current() {
  return PATTERNS[Math.min(game.pattern, PATTERNS.length - 1)];
}

export function board(box) {
  const width = box.right - box.left;
  const height = box.bottom - box.top;
  const buttonW = Math.min(360, width - 24);
  const buttonY = box.bottom - 124;
  const y = box.top + 136;
  const size = Math.max(220, Math.min(width - 16, buttonY - 56 - y));
  const x = (box.left + box.right) / 2 - size / 2;
  return {
    x: x, y: y, size: size,
    cx: (box.left + box.right) / 2,
    button: { x: (box.left + box.right) / 2 - buttonW / 2, y: buttonY, w: buttonW, h: 100 },
  };
}

export function pointAt(view, i) {
  const p = current().points[i];
  return { x: view.x + p[0] * view.size, y: view.y + p[1] * view.size };
}

export function tapNode(store, view, p) {
  if (game.state !== 'play') return false;
  const node = pointAt(view, game.next);
  const dx = p.x - node.x;
  const dy = p.y - node.y;
  if (dx * dx + dy * dy > 52 * 52) {
    game.hint = '点亮的那个糖点';
    return false;
  }
  game.covered[game.next] = true;
  game.next += 1;
  game.score += 12;
  game.trail.push({ x: node.x, y: node.y });
  if (game.next >= current().points.length) {
    game.score += 40;
    advance(store);
  } else {
    game.hint = current().name + '  ' + game.next + '/' + current().points.length;
  }
  return true;
}

export function addTrail(view, p) {
  if (game.state !== 'play') return;
  if (p.x < view.x || p.x > view.x + view.size || p.y < view.y || p.y > view.y + view.size) return;
  const last = game.trail[game.trail.length - 1];
  if (last && Math.hypot(p.x - last.x, p.y - last.y) < 8) return;
  game.trail.push({ x: p.x, y: p.y });
  if (game.trail.length > 240) game.trail.shift();
  current().points.forEach(function (_, i) {
    if (game.covered[i]) return;
    const node = pointAt(view, i);
    if (Math.hypot(p.x - node.x, p.y - node.y) <= 36) game.covered[i] = true;
  });
  const done = game.covered.every(Boolean);
  game.hint = done ? '糖丝连上了，点「画好了」' : '沿着糖点拖出糖丝';
}

export function finishDraw(store) {
  if (game.state !== 'play') return false;
  const got = game.covered.filter(Boolean).length;
  if (got < current().points.length) {
    game.hint = '还有糖点没连上';
    return false;
  }
  game.score += 50;
  advance(store);
  return true;
}

export function tick() {
  return game.state === 'play';
}

export function inside(p, r) {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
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
  ctx.fillStyle = '#6b3e24';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#8a5330';
  ctx.fillRect(0, Math.floor(canvas.height * 0.78), canvas.width, Math.ceil(canvas.height * 0.22));
}

export function drawHud(ctx, font, box, best) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff4dc';
  ctx.font = '52px ' + font;
  ctx.fillText(game.state === 'ready' ? '画糖画' : String(game.score), (box.left + box.right) / 2, box.top + 46);
  ctx.font = '28px ' + font;
  ctx.fillStyle = '#f3d2a4';
  const line = game.state === 'play'
    ? current().name + '    第 ' + (game.pattern + 1) + '/3 幅    最高 ' + best
    : '最高 ' + best;
  ctx.fillText(line, (box.left + box.right) / 2, box.top + 100);
}

export function drawBoard(ctx, view, detail) {
  ctx.fillStyle = '#c9843e';
  roundRect(ctx, view.x, view.y, view.size, view.size, 28);
  ctx.fill();
  ctx.fillStyle = '#e0a45a';
  roundRect(ctx, view.x + 16, view.y + 16, view.size - 32, view.size - 32, 20);
  ctx.fill();

  const pts = current().points;
  ctx.strokeStyle = 'rgba(120, 62, 24, 0.35)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  pts.forEach(function (_, i) {
    const p = pointAt(view, i);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.stroke();

  if (game.trail.length > 1) {
    ctx.strokeStyle = '#f6d48a';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    game.trail.forEach(function (p, i) {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
  }

  pts.forEach(function (_, i) {
    const p = pointAt(view, i);
    const lit = game.state === 'play' && !detail && i === game.next;
    ctx.fillStyle = game.covered[i] ? '#f6d48a' : (lit ? '#fff4c8' : '#8a4e28');
    ctx.beginPath();
    ctx.arc(p.x, p.y, lit ? 22 : 16, 0, Math.PI * 2);
    ctx.fill();
  });
}

export function drawHint(ctx, font, view) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff4dc';
  ctx.font = '30px ' + font;
  const text = game.state === 'over' ? game.hint + '，得分 ' + game.score : game.hint;
  ctx.fillText(text, view.cx, view.button.y - 32);
}

export function drawButton(ctx, font, label, r) {
  ctx.fillStyle = '#c45c28';
  roundRect(ctx, r.x, r.y, r.w, r.h, r.h / 2);
  ctx.fill();
  ctx.fillStyle = '#fff8ee';
  ctx.font = '40px ' + font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
}
