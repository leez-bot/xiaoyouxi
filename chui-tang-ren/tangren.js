// 吹糖人：糖稀自己鼓起来，点一下封口。Feed 和详情页共用这一局。
const PIECES = 5;
const MAX_BURST = 3;

export const game = {
  state: 'ready',
  score: 0,
  piece: 0,
  bursts: 0,
  size: 0.24,
  target: 0.7,
  grow: 0.16,
  phase: 'blow',
  wait: 0,
  pull: 0,
  lastGain: 0,
  hint: '糖泡鼓到金圈时，点一下封口',
  newBest: false,
};

export function start() {
  Object.assign(game, {
    state: 'play', score: 0, piece: 0, bursts: 0, pull: 0, lastGain: 0, newBest: false,
  });
  nextPiece();
}

function nextPiece() {
  game.piece += 1;
  game.size = 0.22;
  game.target = 0.56 + ((game.piece - 1) % 3) * 0.12;
  game.grow = 0.15 + game.piece * 0.02;
  game.phase = 'blow';
  game.pull = 0;
  game.wait = 0;
  game.hint = '第 ' + game.piece + ' 只，鼓到金圈时点一下';
}

function endRound(store) {
  game.state = 'over';
  game.phase = 'over';
  game.newBest = game.score > store.best;
  store.recordBest(game.score);
  game.hint = game.newBest ? '新纪录' : '这一锅吹完了';
}

function afterPause(store) {
  if (game.bursts >= MAX_BURST || game.piece >= PIECES) endRound(store);
  else nextPiece();
}

export function seal(store) {
  if (game.state !== 'play' || game.phase !== 'blow') return false;
  const err = Math.abs(game.size - game.target);
  const gain = Math.max(0, Math.round(120 - err * 260));
  game.score += gain;
  game.lastGain = gain;
  game.phase = 'shape';
  game.wait = 2.2;
  game.hint = gain >= 90 ? '封口正好' : '封早了或封晚了';
  return true;
}

export function pullBy(distance) {
  if (game.state !== 'play' || game.phase !== 'shape') return;
  game.pull = Math.min(1, game.pull + distance / 180);
  game.hint = '拉开一点，糖人就有样子了';
}

export function tick(dt, store) {
  if (game.state !== 'play') return false;
  if (game.phase === 'blow') {
    game.size += game.grow * dt;
    if (game.size >= 1.16) {
      game.bursts += 1;
      game.lastGain = 0;
      game.phase = 'pause';
      game.wait = 1;
      game.hint = '吹破了，还剩 ' + (MAX_BURST - game.bursts) + ' 次';
    }
    return true;
  }
  if (game.phase === 'shape' || game.phase === 'pause') {
    game.wait -= dt;
    if (game.wait <= 0) {
      if (game.phase === 'shape' && game.pull > 0.15) {
        const bonus = Math.round(game.pull * 36);
        game.score += bonus;
        game.lastGain += bonus;
      }
      afterPause(store);
    }
    return true;
  }
  return false;
}

export function layout(box) {
  const width = box.right - box.left;
  const height = box.bottom - box.top;
  const cx = (box.left + box.right) / 2;
  const radius = Math.max(96, Math.min(150, width * 0.32, height * 0.2));
  const cy = box.top + height * 0.48;
  const buttonW = Math.min(360, width - 24);
  return {
    cx: cx,
    cy: cy,
    radius: radius,
    button: { x: cx - buttonW / 2, y: Math.min(box.bottom - 128, cy + radius + 150), w: buttonW, h: 104 },
  };
}

export function hitBlob(view, p) {
  const r = view.radius * Math.max(0.45, game.size);
  const dx = p.x - view.cx;
  const dy = p.y - (view.cy - 10);
  return dx * dx + dy * dy <= (r + 28) * (r + 28);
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
  const cw = canvas.width;
  const ch = canvas.height;
  ctx.fillStyle = '#3a2418';
  ctx.fillRect(0, 0, cw, ch);
  ctx.fillStyle = '#5a3424';
  ctx.fillRect(0, Math.floor(ch * 0.7), cw, Math.ceil(ch * 0.3));
  ctx.fillStyle = '#c9843a';
  ctx.fillRect(0, Math.floor(ch * 0.7), cw, 8);
}

export function drawHud(ctx, font, box, best) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe7c2';
  ctx.font = '52px ' + font;
  const title = game.state === 'ready' ? '吹糖人' : String(game.score);
  ctx.fillText(title, (box.left + box.right) / 2, box.top + 48);
  ctx.font = '28px ' + font;
  ctx.fillStyle = '#f0c48a';
  const line = game.state === 'play'
    ? '第 ' + game.piece + '/' + PIECES + ' 只    吹破 ' + game.bursts + '/' + MAX_BURST + '    最高 ' + best
    : '最高 ' + best;
  ctx.fillText(line, (box.left + box.right) / 2, box.top + 104);
}

export function drawStall(ctx, view) {
  const r = view.radius * (game.phase === 'blow' || game.state === 'ready' ? Math.max(0.28, game.size) : Math.max(0.5, game.size));
  ctx.strokeStyle = '#e7c39a';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(view.cx, view.cy + r + 8);
  ctx.lineTo(view.cx, view.cy + r + 168);
  ctx.stroke();

  if (game.state === 'play' && game.phase === 'blow') {
    ctx.strokeStyle = 'rgba(255, 214, 120, 0.9)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(view.cx, view.cy - 8, view.radius * game.target, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = game.phase === 'pause' ? '#a85a3a' : '#f0b15a';
  ctx.beginPath();
  ctx.ellipse(view.cx, view.cy - 8, r * 0.92, r, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 244, 220, 0.45)';
  ctx.beginPath();
  ctx.ellipse(view.cx - r * 0.28, view.cy - r * 0.28, r * 0.22, r * 0.14, -0.5, 0, Math.PI * 2);
  ctx.fill();

  if (game.phase === 'shape' || (game.state === 'over' && game.pull > 0)) {
    const ear = 16 + game.pull * 28;
    ctx.fillStyle = '#e39a45';
    ctx.beginPath();
    ctx.ellipse(view.cx - r * 0.72, view.cy - r * 0.15, ear, ear * 0.7, -0.4, 0, Math.PI * 2);
    ctx.ellipse(view.cx + r * 0.72, view.cy - r * 0.15, ear, ear * 0.7, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#4a2a1c';
  ctx.beginPath();
  ctx.arc(view.cx - r * 0.28, view.cy - 16, 7, 0, Math.PI * 2);
  ctx.arc(view.cx + r * 0.28, view.cy - 16, 7, 0, Math.PI * 2);
  ctx.fill();
}

export function drawHint(ctx, font, view) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe7c2';
  ctx.font = '30px ' + font;
  const text = game.state === 'over'
    ? game.hint + '，得分 ' + game.score
    : (game.lastGain && game.phase !== 'blow' ? game.hint + '  +' + game.lastGain : game.hint);
  ctx.fillText(text, view.cx, view.button.y - 36);
}

export function drawButton(ctx, font, label, r) {
  ctx.fillStyle = '#d9782e';
  roundRect(ctx, r.x, r.y, r.w, r.h, r.h / 2);
  ctx.fill();
  ctx.fillStyle = '#fff8ee';
  ctx.font = '40px ' + font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
}
