// 打铁花：铁水泼向夜空。Feed 点一下泼出，详情页可以先拖方向再泼。
const THROWS = 10;

export const game = {
  state: 'ready',
  score: 0,
  thrown: 0,
  time: 0,
  aim: 0,
  phase: 'aim',
  wait: 0,
  lastGain: 0,
  hint: '光圈靠近中间时，点一下泼出去',
  newBest: false,
  sparks: [],
};

export function start() {
  Object.assign(game, {
    state: 'play', score: 0, thrown: 0, time: 0, aim: 0, phase: 'aim', wait: 0, lastGain: 0, newBest: false,
    hint: '光圈靠近中间时，点一下泼出去',
  });
  game.sparks.length = 0;
}

function ringX(view) {
  const span = Math.max(80, (view.right - view.left) * 0.32);
  return view.cx + Math.sin(game.time * (1.1 + game.thrown * 0.08)) * span;
}

export function target(view) {
  return { x: ringX(view), y: view.ringY, r: 46 };
}

function finish(store) {
  game.state = 'over';
  game.phase = 'over';
  game.newBest = game.score > store.best;
  store.recordBest(game.score);
  game.hint = game.newBest ? '新纪录' : '这一炉打完了';
}

export function setAim(dx) {
  if (game.state !== 'play' || game.phase !== 'aim') return;
  game.aim = Math.max(-1, Math.min(1, game.aim + dx / 220));
  game.hint = '拖一拖对准光圈，再点勺子泼出去';
}

export function pour(store, view, aimed) {
  if (game.state !== 'play' || game.phase !== 'aim') return false;
  const ring = target(view);
  const hitX = aimed ? view.cx + game.aim * Math.max(80, (view.right - view.left) * 0.32) : view.cx;
  const err = Math.abs(hitX - ring.x);
  const gain = Math.max(0, Math.round(100 - err * 0.55));
  game.score += gain;
  game.lastGain = gain;
  game.thrown += 1;
  game.phase = 'fly';
  game.wait = 0.85;
  game.hint = gain >= 80 ? '铁花开了' : '偏了一点';
  burst(hitX, ring.y, gain);
  return true;
}

function burst(x, y, gain) {
  const n = 8 + Math.round(gain / 12);
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
    const sp = 80 + Math.random() * 160;
    game.sparks.push({
      x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.7 + Math.random() * 0.3,
    });
  }
  if (game.sparks.length > 36) game.sparks.splice(0, game.sparks.length - 36);
}

export function tick(dt, store) {
  game.time += dt;
  for (let i = game.sparks.length - 1; i >= 0; i--) {
    const s = game.sparks[i];
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 220 * dt;
    if (s.life <= 0) game.sparks.splice(i, 1);
  }
  if (game.state !== 'play') return game.sparks.length > 0;
  if (game.phase === 'fly') {
    game.wait -= dt;
    if (game.wait <= 0) {
      if (game.thrown >= THROWS) finish(store);
      else {
        game.phase = 'aim';
        game.aim = 0;
        game.hint = '光圈靠近中间时，点一下泼出去';
      }
    }
  }
  return true;
}

export function layout(box) {
  const width = box.right - box.left;
  const height = box.bottom - box.top;
  const cx = (box.left + box.right) / 2;
  const buttonW = Math.min(360, width - 24);
  return {
    cx: cx,
    left: box.left,
    right: box.right,
    ringY: box.top + height * 0.34,
    ladleY: box.top + height * 0.62,
    button: { x: cx - buttonW / 2, y: Math.min(box.bottom - 128, box.top + height * 0.74), w: buttonW, h: 104 },
  };
}

export function hitLadle(view, p) {
  const dx = p.x - view.cx;
  const dy = p.y - view.ladleY;
  return dx * dx + dy * dy <= 78 * 78;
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
  ctx.fillStyle = '#120b09';
  ctx.fillRect(0, 0, cw, ch);
  ctx.fillStyle = '#2a140e';
  ctx.fillRect(0, Math.floor(ch * 0.68), cw, Math.ceil(ch * 0.32));
  ctx.fillStyle = '#ff7a32';
  ctx.beginPath();
  ctx.ellipse(cw * 0.5, ch * 0.78, cw * 0.28, 36, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawHud(ctx, font, box, best) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe1b0';
  ctx.font = '52px ' + font;
  ctx.fillText(game.state === 'ready' ? '打铁花' : String(game.score), (box.left + box.right) / 2, box.top + 48);
  ctx.font = '28px ' + font;
  ctx.fillStyle = '#f0b27a';
  const line = game.state === 'play'
    ? '第 ' + Math.min(THROWS, game.thrown + (game.phase === 'aim' ? 1 : 0)) + '/' + THROWS + ' 泼    最高 ' + best
    : '最高 ' + best;
  ctx.fillText(line, (box.left + box.right) / 2, box.top + 104);
}

export function drawScene(ctx, view, aimed) {
  const ring = target(view);
  if (game.state !== 'ready') {
    ctx.strokeStyle = '#ffd27a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (aimed && game.phase === 'aim') {
    const hitX = view.cx + game.aim * Math.max(80, (view.right - view.left) * 0.32);
    ctx.strokeStyle = 'rgba(255, 180, 90, 0.8)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(view.cx, view.ladleY - 20);
    ctx.lineTo(hitX, ring.y + 20);
    ctx.stroke();
  }
  ctx.fillStyle = '#8d8f96';
  ctx.beginPath();
  ctx.ellipse(view.cx, view.ladleY, 70, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff9a3c';
  ctx.beginPath();
  ctx.ellipse(view.cx, view.ladleY - 6, 48, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c9b39a';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(view.cx + 64, view.ladleY);
  ctx.lineTo(view.cx + 150, view.ladleY + 36);
  ctx.stroke();

  game.sparks.forEach(function (s) {
    ctx.globalAlpha = Math.max(0, s.life);
    ctx.fillStyle = s.life > 0.4 ? '#ffe08a' : '#ff7a32';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  });
}

export function drawHint(ctx, font, view) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe1b0';
  ctx.font = '30px ' + font;
  const text = game.state === 'over'
    ? game.hint + '，得分 ' + game.score
    : (game.phase === 'fly' ? game.hint + '  +' + game.lastGain : game.hint);
  ctx.fillText(text, view.cx, view.button.y - 36);
}

export function drawButton(ctx, font, label, r) {
  ctx.fillStyle = '#e36a28';
  roundRect(ctx, r.x, r.y, r.w, r.h, r.h / 2);
  ctx.fill();
  ctx.fillStyle = '#fff6ea';
  ctx.font = '40px ' + font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
}
