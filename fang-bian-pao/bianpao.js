// 放鞭炮：点引线、逐响接住、长挂补引线、掐尾。画面是红纸屑和闪光。
const STRINGS = [
  { name: '短挂', n: 8, window: 0.9, pauseAt: [] },
  { name: '中挂', n: 12, window: 0.72, pauseAt: [] },
  { name: '长挂', n: 16, window: 0.58, pauseAt: [6, 11] },
];

export const game = {
  state: 'ready', score: 0, index: 0, phase: 'hang', hint: '三挂依次上场',
  fuseT: 0, lit: -1, caught: 0, chain: 0, bestChain: 0, tails: 0, fuseMiss: 0,
  pauseWait: 0, tailT: 0, sparks: [], log: [], newBest: false, wait: 0,
};

function cur() { return STRINGS[Math.min(game.index, STRINGS.length - 1)]; }

function begin() {
  game.phase = 'fuse';
  game.fuseT = 0;
  game.lit = -1;
  game.caught = 0;
  game.chain = 0;
  game.fuseMiss = 0;
  game.pauseWait = 0;
  game.tailT = 0;
  game.hint = cur().name + '，点晃着的引线';
}

export function start() {
  Object.assign(game, { state: 'play', score: 0, index: 0, tails: 0, bestChain: 0, newBest: false });
  game.log = [];
  game.sparks = [];
  begin();
}

function finish(store) {
  game.state = 'over';
  game.phase = 'over';
  game.newBest = game.score > store.best;
  store.recordBest(game.score);
}

export function result() {
  const s = game.score;
  if (s >= 240) return { title: '满院红', line: '长挂也接住了。红纸屑落定。', color: '#c42828', stamp: '满' };
  if (s >= 160) return { title: '一挂接一挂', line: '三挂都放完了，收尾也还整齐。', color: '#d94a2a', stamp: '接' };
  if (s >= 80) return { title: '响了几声', line: '院子里有动静了，下一挂还可以再接住几响。', color: '#c46a32', stamp: '响' };
  return { title: '引线潮了', line: '有一挂没点着。下一挂从短的开始。', color: '#6a3030', stamp: '潮' };
}

function pop(x, y) {
  for (let i = 0; i < 10; i++) {
    game.sparks.push({ x: x, y: y, vx: (Math.random() - 0.5) * 180, vy: -40 - Math.random() * 120, life: 0.6 });
  }
}

function nextString(store) {
  game.log.push({ name: cur().name, caught: game.caught, n: cur().n, tail: game.phase === 'doneTail' });
  if (game.index >= STRINGS.length - 1) finish(store);
  else { game.index += 1; begin(); }
}

export function tick(dt, store) {
  for (let i = game.sparks.length - 1; i >= 0; i--) {
    const s = game.sparks[i];
    s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 160 * dt;
    if (s.life <= 0) game.sparks.splice(i, 1);
  }
  if (game.state !== 'play') return game.sparks.length > 0;
  if (game.phase === 'fuse') {
    game.fuseT += dt;
    if (game.fuseT >= 5) {
      game.hint = '引线没点着，这一挂灭了';
      game.phase = 'gap';
      game.wait = 0.7;
      game.caught = 0;
    }
    return true;
  }
  if (game.phase === 'burn') {
    game.fuseT += dt;
    const step = cur().window;
    if (cur().pauseAt.indexOf(game.lit) >= 0 && game.pauseWait >= 0 && game.lit >= 0 && game.needRelight) {
      game.pauseWait += dt;
      if (game.pauseWait > 4) {
        game.hint = '补引线太慢，后面不响了';
        game.phase = 'gap';
        game.wait = 0.7;
      }
      return true;
    }
    if (game.fuseT >= step) {
      game.fuseT = 0;
      if (game.lit >= 0 && !game.caughtThis) game.chain = 0;
      game.lit += 1;
      game.caughtThis = false;
      if (game.lit >= cur().n) {
        game.phase = 'tail';
        game.tailT = 1.2;
        game.hint = '掐尾，1.2 秒内点中';
      } else if (cur().pauseAt.indexOf(game.lit - 1) >= 0) {
        game.needRelight = true;
        game.pauseWait = 0;
        game.hint = '引线顿住了，再点一次引线';
      } else {
        game.hint = '点正在亮的那一节';
        pop(360, 700 - game.lit * 28);
      }
    }
    return true;
  }
  if (game.phase === 'tail') {
    game.tailT -= dt;
    if (game.tailT <= 0) {
      game.hint = '收尾散了，这挂仍算放完';
      game.phase = 'gap';
      game.wait = 0.7;
    }
    return true;
  }
  if (game.phase === 'gap') {
    game.wait -= dt;
    if (game.wait <= 0) nextString(store);
    return true;
  }
  return true;
}

export function layout(box) {
  const cx = (box.left + box.right) / 2;
  return {
    cx: cx, box: box,
    fuse: { x: cx - 50, y: box.top + 620, w: 100, h: 70 },
    tail: { x: cx - 150, y: box.bottom - 230, w: 300, h: 80 },
    button: { x: cx - 160, y: box.bottom - 124, w: 320, h: 96 },
    top: box.top + 180,
  };
}
export function inside(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

function crackerY(view, i) { return view.top + (cur().n - 1 - i) * 28; }

function lightFuse() {
  game.score += 10;
  game.phase = 'burn';
  game.lit = -1;
  game.fuseT = 0;
  game.needRelight = false;
  game.hint = '火沿鞭往上走，点亮着的那一节';
}

function catchLit() {
  if (game.caughtThis) { game.hint = '这响已经接过了'; return; }
  game.caughtThis = true;
  game.caught += 1;
  game.score += 6;
  game.hint = '接住了，已接 ' + game.caught + ' 响';
}

export function onFeedTap(store, view, p) {
  if (game.state !== 'play') { if (inside(p, view.button)) start(); return; }
  if (game.phase === 'fuse' || game.needRelight) {
    const sway = Math.sin(performance.now() / 240) * 36;
    if (Math.hypot(p.x - (view.cx + sway), p.y - view.fuse.y) < 48) {
      if (game.needRelight) { game.needRelight = false; game.hint = '引线续上了'; }
      else lightFuse();
    } else game.hint = '点到纸筒了，引线还没着';
    return;
  }
  if (game.phase === 'burn' && game.lit >= 0) {
    const y = crackerY(view, game.lit);
    if (Math.hypot(p.x - view.cx, p.y - y) < 36) catchLit();
    else { game.hint = '没点中正在亮的那一节'; }
    return;
  }
  if (game.phase === 'tail' && inside(p, view.tail)) {
    game.score += 20;
    game.tails += 1;
    game.phase = 'doneTail';
    game.hint = '这挂放完整';
    game.phase = 'gap';
    game.wait = 0.65;
  }
}

function finishTail(okHint) {
  game.score += 20;
  game.tails += 1;
  game.hint = okHint;
  game.phase = 'gap';
  game.wait = 0.65;
}

export function onDetailDown(store, view, p) {
  if (game.state !== 'play') { if (inside(p, view.button)) start(); return null; }
  if (game.phase === 'burn') return { kind: 'drag', y: p.y };
  if (game.phase === 'tail') return { kind: 'tail', x: p.x, y: p.y };
  onFeedTap(store, view, p);
  return null;
}
export function onDetailMove(store, view, p, drag) {
  if (!drag || drag.kind !== 'drag' || game.phase !== 'burn' || game.lit < 0) return;
  const y = crackerY(view, game.lit);
  if (Math.abs(p.y - y) < 30 && Math.abs(p.x - view.cx) < 50) catchLit();
}
export function onDetailUp(store, view, p, drag) {
  if (!drag || drag.kind !== 'tail' || game.phase !== 'tail') return;
  if (inside(p, view.tail) || Math.hypot(p.x - drag.x, p.y - drag.y) < 18) finishTail('这挂放完整');
}

export function onDetailPinch(store, view, pinch) {
  if (game.state !== 'play' || pinch.done || !pinch.start) return;
  const scale = pinch.gap / pinch.start;
  if (game.phase === 'tail' && scale < 0.84) {
    pinch.done = true;
    finishTail('双指合拢，掐住尾了');
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export function drawScene(ctx, app, detail) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#2a1010'; ctx.fillRect(0, 0, app.canvas.width, app.canvas.height);
  if (!app.box) return;
  const view = layout(app.box);
  app.applyDesignTransform(ctx);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe1c0'; ctx.font = '50px ' + app.font;
  ctx.fillText(game.state === 'ready' ? '放鞭炮' : String(game.score), view.cx, app.box.top + 44);
  ctx.font = '26px ' + app.font;
  ctx.fillText(game.state === 'play' ? (cur().name + '    第 ' + (game.index + 1) + '/3 挂    最高 ' + app.store.best) : ('最高 ' + app.store.best), view.cx, app.box.top + 96);
  if (game.state === 'over') { drawResult(ctx, app, view); return; }

  if (game.state === 'play') {
    for (let i = 0; i < cur().n; i++) {
      const y = crackerY(view, i);
      ctx.fillStyle = i === game.lit ? '#ffe08a' : i < game.lit ? '#8a3030' : '#d23a32';
      roundRect(ctx, view.cx - 16, y - 12, 32, 24, 6); ctx.fill();
    }
    const sway = Math.sin(performance.now() / 240) * 36;
    ctx.strokeStyle = '#f0c070'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(view.cx, crackerY(view, 0) + 12); ctx.lineTo(view.cx + sway, view.fuse.y); ctx.stroke();
  }
  game.sparks.forEach(function (s) {
    ctx.globalAlpha = Math.max(0, s.life); ctx.fillStyle = '#ff6a4a';
    ctx.fillRect(s.x, s.y, 6, 10); ctx.globalAlpha = 1;
  });
  ctx.fillStyle = '#ffe1c0'; ctx.font = '28px ' + app.font;
  ctx.fillText(detail && game.phase === 'burn' ? '按住火头顺着鞭往上拖' : game.hint, view.cx, view.button.y - 28);
  if (game.state !== 'play') drawButton(ctx, app.font, '开始放', view.button);
  else if (game.phase === 'tail') drawButton(ctx, app.font, '掐尾', view.tail);
}

function drawResult(ctx, app, view) {
  const tier = result();
  ctx.fillStyle = tier.color;
  roundRect(ctx, app.box.left + 12, app.box.top + 128, app.box.right - app.box.left - 24, 500, 28); ctx.fill();
  ctx.fillStyle = '#fff4dc'; ctx.font = '52px ' + app.font; ctx.fillText(tier.title, view.cx, app.box.top + 200);
  ctx.font = '28px ' + app.font;
  ctx.fillText('本局 ' + game.score + '    最高 ' + Math.max(app.store.best, game.score), view.cx, app.box.top + 270);
  ctx.fillText(tier.line, view.cx, app.box.top + 330);
  game.log.forEach(function (item, i) {
    ctx.fillText(item.name + ' 接住 ' + item.caught + '/' + item.n + (item.tail ? ' 掐尾' : ''), view.cx, app.box.top + 380 + i * 36);
  });
  drawButton(ctx, app.font, '再放一轮', view.button);
}
function drawButton(ctx, font, label, r) {
  ctx.fillStyle = '#e24a32'; roundRect(ctx, r.x, r.y, r.w, r.h, r.h / 2); ctx.fill();
  ctx.fillStyle = '#fff8ee'; ctx.font = '40px ' + font; ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
}
