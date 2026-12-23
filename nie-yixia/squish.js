// 捏一下：Feed 和详情页共用的规则、进度和画法。这里不接输入。
const ROUND = 30;

export const game = {
  state: 'ready',
  score: 0,
  combo: 0,
  bestCombo: 0,
  left: ROUND,
  newBest: false,
  squash: 0,
  squashVel: 0,
  wobble: 0,
  hint: '点一下，捏扁它',
};

const pops = [];

export function start() {
  Object.assign(game, {
    state: 'play',
    score: 0,
    combo: 0,
    bestCombo: 0,
    left: ROUND,
    newBest: false,
    squash: 0.35,
    squashVel: 0,
    wobble: 0,
    hint: '连着点，别停',
  });
  pops.length = 0;
}

function finish(store) {
  game.state = 'over';
  game.combo = 0;
  game.newBest = game.score > store.best;
  store.recordBest(game.score);
  game.hint = game.newBest ? '新纪录' : '时间到';
}

export function tick(dt, store) {
  game.squashVel += (-game.squash * 46 - game.squashVel * 9) * dt;
  game.squash += game.squashVel * dt;
  if (game.squash < 0) game.squash = 0;
  game.wobble += dt * 6;
  for (let i = pops.length - 1; i >= 0; i--) {
    pops[i].t += dt;
    pops[i].y -= dt * 80;
    if (pops[i].t >= 0.55) pops.splice(i, 1);
  }
  if (game.state !== 'play') return game.squash > 0.01 || pops.length > 0;
  game.left -= dt;
  if (game.left <= 0) {
    game.left = 0;
    finish(store);
  }
  return true;
}

export function squeeze(store) {
  if (game.state === 'ready' || game.state === 'over') start();
  if (game.state !== 'play') return false;
  game.score += 1;
  game.combo += 1;
  if (game.combo > game.bestCombo) game.bestCombo = game.combo;
  game.squash = Math.min(1.15, game.squash + 0.72);
  game.squashVel = 2.4;
  game.hint = game.combo >= 8 ? '手感来了' : '再捏一下';
  pops.push({ x: (Math.random() - 0.5) * 120, y: -36, t: 0, text: game.combo >= 5 ? '啪' : '捏' });
  if (pops.length > 10) pops.shift();
  store.recordBest(game.score);
  return true;
}

export function layout(box) {
  const width = box.right - box.left;
  const height = box.bottom - box.top;
  const cx = (box.left + box.right) / 2;
  const radius = Math.max(92, Math.min(168, width * 0.34, height * 0.22));
  const cy = box.top + height * 0.52;
  const buttonW = Math.min(360, width - 24);
  return {
    cx: cx,
    cy: cy,
    radius: radius,
    button: { x: cx - buttonW / 2, y: Math.min(box.bottom - 132, cy + radius + 78), w: buttonW, h: 108 },
  };
}

export function hitBlob(view, p) {
  const rx = view.radius * (1 + game.squash * 0.28);
  const ry = view.radius * (1 - game.squash * 0.34);
  const dx = (p.x - view.cx) / rx;
  const dy = (p.y - view.cy) / ry;
  return dx * dx + dy * dy <= 1.15;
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

export function drawBackground(ctx, canvas, detail) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const cw = canvas.width;
  const ch = canvas.height;
  ctx.fillStyle = detail ? '#f3d7c4' : '#f7e4d4';
  ctx.fillRect(0, 0, cw, ch);
  ctx.fillStyle = detail ? '#efcbb4' : '#f3dccb';
  ctx.fillRect(0, Math.floor(ch * 0.62), cw, Math.ceil(ch * 0.38));
}

export function drawHud(ctx, font, box, best) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#5c3a32';
  ctx.font = '56px ' + font;
  const title = game.state === 'ready' ? '捏一下' : String(game.score);
  ctx.fillText(title, (box.left + box.right) / 2, box.top + 46);
  ctx.font = '30px ' + font;
  ctx.fillStyle = '#8a5a4c';
  const line = game.state === 'play'
    ? '还剩 ' + Math.ceil(game.left) + ' 秒    最高 ' + best
    : '最高 ' + best + '    最长连捏 ' + game.bestCombo;
  ctx.fillText(line, (box.left + box.right) / 2, box.top + 104);
}

export function drawBlob(ctx, view) {
  const squash = game.squash;
  const rx = view.radius * (1 + squash * 0.34);
  const ry = view.radius * (1 - squash * 0.38);
  const bounce = Math.sin(game.wobble) * 4 * (1 - Math.min(1, squash));

  ctx.fillStyle = 'rgba(120, 64, 48, 0.12)';
  ctx.beginPath();
  ctx.ellipse(view.cx, view.cy + ry * 0.78, rx * 0.72, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ff8f7a';
  ctx.beginPath();
  ctx.ellipse(view.cx, view.cy + bounce, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffd2c4';
  ctx.beginPath();
  ctx.ellipse(view.cx - rx * 0.28, view.cy - ry * 0.28 + bounce, rx * 0.22, ry * 0.16, -0.5, 0, Math.PI * 2);
  ctx.fill();

  const eyeY = view.cy - ry * 0.08 + bounce;
  const eyeOpen = squash > 0.55 ? 0.18 : 1;
  ctx.fillStyle = '#4a2c28';
  ctx.beginPath();
  ctx.ellipse(view.cx - rx * 0.28, eyeY, 10, 14 * eyeOpen, 0, 0, Math.PI * 2);
  ctx.ellipse(view.cx + rx * 0.28, eyeY, 10, 14 * eyeOpen, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ff6f86';
  ctx.beginPath();
  ctx.ellipse(view.cx - rx * 0.46, view.cy + ry * 0.16 + bounce, 16, 10, 0, 0, Math.PI * 2);
  ctx.ellipse(view.cx + rx * 0.46, view.cy + ry * 0.16 + bounce, 16, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#4a2c28';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(view.cx, view.cy + ry * 0.12 + bounce, 22, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  pops.forEach(function (pop) {
    ctx.globalAlpha = Math.max(0, 1 - pop.t / 0.55);
    ctx.fillStyle = '#c4513a';
    ctx.font = '32px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(pop.text, view.cx + pop.x, view.cy - view.radius + pop.y);
    ctx.globalAlpha = 1;
  });
}

export function drawHint(ctx, font, view) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#6d463c';
  ctx.font = '32px ' + font;
  const text = game.state === 'over'
    ? (game.newBest ? '新纪录！这局捏了 ' : '时间到，这局捏了 ') + game.score + ' 下'
    : game.hint;
  ctx.fillText(text, view.cx, view.button.y - 36);
}

export function drawButton(ctx, font, label, r, pressed) {
  const pad = pressed ? 3 : 0;
  ctx.fillStyle = '#e85d4c';
  roundRect(ctx, r.x + pad, r.y + pad, r.w - pad * 2, r.h - pad * 2, (r.h - pad * 2) / 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '40px ' + font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
}
