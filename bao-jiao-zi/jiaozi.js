// 包饺子：选馅、擀皮、放馅、捏褶，六只下锅再捞。
const FILL = [
  { id: 'cabbage', name: '白菜猪肉', mul: 1, tight: 1 },
  { id: 'leek', name: '韭菜鸡蛋', mul: 1.1, tight: 0.9 },
  { id: 'fresh', name: '三鲜', mul: 1.3, tight: 0.75 },
];

export const game = {
  state: 'ready', score: 0, fill: 0, phase: 'fill', hint: '一局选一盆馅',
  made: 0, reroll: 2, skin: 0, fillAmt: 0, pleat: 0, pleats: [], dumplings: [],
  pot: [], newBest: false, wait: 0,
};

function fill() { return FILL[game.fill]; }
function mul(n) { return Math.round(n * fill().mul); }

export function start() {
  Object.assign(game, { state: 'play', score: 0, fill: 0, phase: 'fill', made: 0, reroll: 2, newBest: false, hint: '白菜好包分低，三鲜分高也更容易出水' });
  game.dumplings = [];
  game.pot = [];
}

function finish(store) {
  game.state = 'over';
  game.newBest = game.score > store.best;
  store.recordBest(game.score);
}

export function result() {
  const s = game.score;
  if (s >= 250) return { title: '只只鼓肚', line: '褶是合上的，捞的时候也赶上了。', color: '#c45c28', stamp: '鼓' };
  if (s >= 170) return { title: '一盘整齐', line: '六只都上了桌，熟的占多数。', color: '#d9782e', stamp: '齐' };
  if (s >= 90) return { title: '下锅了', line: '盘子里有饺子了，褶还可以再捏紧。', color: '#c9843a', stamp: '锅' };
  return { title: '皮破了', line: '有的饺子没包住。下一盘先看皮的厚薄。', color: '#6a3a28', stamp: '破' };
}

function nextSkin() {
  game.phase = 'roll';
  game.skin = 0;
  game.fillAmt = 0;
  game.pleat = 0;
  game.pleats = [false, false, false, false, false];
  game.hint = '点面团擀皮，到圈边就停';
}

function wrapScore(open) {
  let s = 0;
  if (game.skin >= 0.62 && game.skin <= 0.82) s += 12;
  else if (game.skin > 0.82 && game.skin <= 0.92) s += 16;
  if (game.fillAmt >= 2 && game.fillAmt <= 3) s += 12;
  s += game.pleats.filter(Boolean).length * 6;
  s = mul(s);
  if (open) s = 0;
  game.dumplings.push({ score: s, broken: game.skin > 0.92, leak: game.fillAmt >= 4, open: open, cook: '' });
}

export function tick(dt, store) {
  if (game.state !== 'play') return false;
  if (game.phase === 'boil') {
    game.wait += dt;
    game.pot.forEach(function (d) {
      if (d.cook === 'rawwait') {
        d.t += dt;
        if (d.t > 1.2 + d.i * 0.35) { d.cook = 'float'; d.floatT = 0; }
      } else if (d.cook === 'float') {
        d.floatT += dt;
        if (d.floatT > 2) { d.cook = 'broke'; d.score = Math.min(d.score, 6); }
      }
    });
    if (game.pot.every(function (d) { return d.cook === 'broke' || d.cook === 'raw' || d.cook === 'done'; })) {
      game.pot.forEach(function (d) { game.score += d.cook === 'done' ? d.scoop : (d.cook === 'raw' ? 4 : 6); });
      finish(store);
    }
    return true;
  }
  return true;
}

export function layout(box) {
  const width = box.right - box.left;
  const cx = (box.left + box.right) / 2;
  return {
    cx: cx, box: box,
    fills: FILL.map(function (_, i) { return { x: box.left + 10, y: box.top + 180 + i * 110, w: width - 20, h: 92 }; }),
    dough: { x: cx - 90, y: box.top + 320, w: 180, h: 180 },
    add: { x: cx - 80, y: box.top + 540, w: 160, h: 72 },
    pleats: [0, 1, 2, 3, 4].map(function (i) { return { x: cx - 160 + i * 64, y: box.top + 500, w: 56, h: 56 }; }),
    pot: [0, 1, 2, 3, 4, 5].map(function (i) { return { x: box.left + 20 + (i % 3) * ((width - 40) / 3), y: box.top + 240 + Math.floor(i / 3) * 140, w: (width - 60) / 3, h: 110 }; }),
    button: { x: cx - 160, y: box.bottom - 124, w: 320, h: 96 },
  };
}
export function inside(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

export function onFeedTap(store, view, p) {
  if (game.state !== 'play') { if (inside(p, view.button)) start(); return; }
  if (game.phase === 'fill') {
    view.fills.forEach(function (r, i) { if (inside(p, r)) { game.fill = i; nextSkin(); } });
    return;
  }
  if (game.phase === 'roll' && inside(p, view.dough)) {
    game.skin += 0.12 * fill().tight;
    if (game.skin > 1) {
      game.hint = '皮擀破了';
      if (game.reroll > 0) { game.reroll -= 1; nextSkin(); }
      else { game.made += 1; if (game.made >= 6) startBoil(); else nextSkin(); }
    } else if (game.skin >= 0.62) game.hint = '皮到圈边了，再点会更薄，点加馅停下';
    if (game.skin >= 0.62 && inside(p, view.add)) {}
    return;
  }
  if (game.phase === 'roll' && game.skin >= 0.5 && inside(p, view.button)) {
    game.phase = 'fillin'; game.hint = '点馅勺加馅，少了瘪，多了撑开';
    return;
  }
  if (game.phase === 'fillin') {
    if (inside(p, view.add) && game.fillAmt < 4) { game.fillAmt += 1; game.hint = '馅 ' + game.fillAmt + ' 档'; }
    if (inside(p, view.button) && game.fillAmt > 0) { game.phase = 'pleat'; game.hint = '按顺序点五个褶'; }
    return;
  }
  if (game.phase === 'pleat') {
    view.pleats.forEach(function (r, i) {
      if (!inside(p, r)) return;
      if (i === game.pleat) { game.pleats[i] = true; game.pleat += 1; game.hint = '褶 ' + game.pleat + '/5'; }
      else game.hint = '这一褶要按顺序';
    });
    if (game.pleat >= 5) {
      wrapScore(false);
      game.made += 1;
      if (game.made >= 6) startBoil();
      else nextSkin();
    } else if (inside(p, view.button)) {
      wrapScore(true);
      game.made += 1;
      game.hint = '有褶没合上，这只不下锅';
      if (game.made >= 6) startBoil();
      else nextSkin();
    }
    return;
  }
  if (game.phase === 'boil') {
    view.pot.forEach(function (r, i) {
      const d = game.pot[i];
      if (!d || !inside(p, r)) return;
      if (d.cook === 'float') { d.cook = 'done'; d.scoop = mul(20); game.hint = '捞出一只'; }
      else if (d.cook === 'rawwait') { d.cook = 'raw'; game.hint = '捞早了，是生的'; }
    });
  }
}

function startBoil() {
  game.phase = 'boil';
  game.wait = 0;
  game.pot = game.dumplings.filter(function (d) { return !d.open; }).map(function (d, i) {
    return { i: i, t: 0, cook: 'rawwait', score: d.score, scoop: 0, floatT: 0 };
  });
  game.dumplings.forEach(function (d) { if (!d.open) game.score += d.score; });
  if (!game.pot.length) game.phase = 'boil';
  game.hint = '看哪只浮起来，再点它捞出';
}

export function onDetailDown(store, view, p) {
  if (game.state !== 'play') { if (inside(p, view.button)) start(); return null; }
  if (game.phase === 'roll' && inside(p, view.dough)) return { kind: 'roll', x: p.x, y: p.y };
  if (game.phase === 'pleat') return { kind: 'pleat', x: p.x };
  if (game.phase === 'boil') return { kind: 'scoop', x: p.x, y: p.y };
  onFeedTap(store, view, p);
  return null;
}
export function onDetailMove(store, view, p, drag) {
  if (!drag) return;
  if (drag.kind === 'roll') {
    const dist = Math.hypot(p.x - view.cx, p.y - (view.dough.y + 90));
    game.skin = Math.min(1.05, dist / 120);
    if (game.skin > 1) game.hint = '推太开，皮要破';
  }
}
export function onDetailPinch(store, view, pinch) {
  if (game.state !== 'play' || pinch.done || !pinch.start) return;
  const scale = pinch.gap / pinch.start;
  if (game.phase === 'roll' && scale > 1.16) {
    game.skin = Math.min(0.9, game.skin + 0.16);
    pinch.done = true;
    game.hint = game.skin >= 0.62 ? '双指拉开，皮到圈边了' : '再拉开一点';
    return;
  }
  if (game.phase === 'pleat' && scale < 0.86) {
    if (game.pleat < 5) {
      game.pleats[game.pleat] = true;
      game.pleat += 1;
    }
    pinch.done = true;
    game.hint = '双指向中间挤，合上一褶';
    if (game.pleat >= 5) {
      wrapScore(false);
      game.made += 1;
      if (game.made >= 6) startBoil();
      else nextSkin();
    }
  }
}

export function onDetailUp(store, view, p, drag) {
  if (!drag) return;
  if (drag.kind === 'roll') {
    if (game.skin > 1) onFeedTap(store, view, { x: view.dough.x + 10, y: view.dough.y + 10 });
    else if (game.skin >= 0.5) { game.phase = 'fillin'; game.hint = '点馅勺加馅'; }
  }
  if (drag.kind === 'pleat') {
    view.pleats.forEach(function (r, i) {
      if (p.x >= r.x && p.x <= r.x + r.w && i === game.pleat) { game.pleats[i] = true; game.pleat += 1; }
    });
    if (game.pleat >= 5) { wrapScore(false); game.made += 1; if (game.made >= 6) startBoil(); else nextSkin(); }
  }
  if (drag.kind === 'scoop') onFeedTap(store, view, p);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export function drawScene(ctx, app, detail) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#6b3e24'; ctx.fillRect(0, 0, app.canvas.width, app.canvas.height);
  if (!app.box) return;
  const view = layout(app.box);
  app.applyDesignTransform(ctx);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff4dc'; ctx.font = '50px ' + app.font;
  ctx.fillText(game.state === 'ready' ? '包饺子' : String(game.score), view.cx, app.box.top + 44);
  ctx.font = '26px ' + app.font;
  ctx.fillText(game.state === 'play' ? ('第 ' + Math.min(6, game.made + 1) + '/6 只    最高 ' + app.store.best) : ('最高 ' + app.store.best), view.cx, app.box.top + 96);
  if (game.state === 'over') { drawResult(ctx, app, view); return; }
  if (game.phase === 'fill') {
    FILL.forEach(function (f, i) {
      const r = view.fills[i];
      ctx.fillStyle = '#f0c070'; roundRect(ctx, r.x, r.y, r.w, r.h, 16); ctx.fill();
      ctx.fillStyle = '#5a2410'; ctx.font = '32px ' + app.font; ctx.fillText(f.name, r.x + r.w / 2, r.y + r.h / 2);
    });
  }
  if (game.phase === 'roll' || game.phase === 'fillin' || game.phase === 'pleat') {
    const rad = 50 + game.skin * 50;
    ctx.fillStyle = '#f3e0c0'; ctx.beginPath(); ctx.arc(view.cx, view.dough.y + 90, rad, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c9843a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(view.cx, view.dough.y + 90, 92, 0, Math.PI * 2); ctx.stroke();
  }
  if (game.phase === 'fillin') drawMini(ctx, app.font, '加馅 ' + game.fillAmt, view.add);
  if (game.phase === 'pleat') {
    view.pleats.forEach(function (r, i) {
      ctx.fillStyle = game.pleats[i] ? '#e8b060' : '#fff1d0';
      roundRect(ctx, r.x, r.y, r.w, r.h, 12); ctx.fill();
    });
  }
  if (game.phase === 'boil') {
    view.pot.forEach(function (r, i) {
      const d = game.pot[i];
      ctx.fillStyle = !d ? '#0000' : d.cook === 'float' ? '#ffe08a' : '#f3e0c0';
      if (d) { roundRect(ctx, r.x, r.y - (d.cook === 'float' ? 16 : 0), r.w, r.h, 16); ctx.fill(); }
      ctx.fillStyle = '#fff4dc'; ctx.font = '24px ' + app.font;
      if (d) ctx.fillText(d.cook === 'float' ? '浮起' : d.cook, r.x + r.w / 2, r.y + 50);
    });
  }
  ctx.fillStyle = '#fff4dc'; ctx.font = '28px ' + app.font;
  ctx.fillText(game.hint, view.cx, view.button.y - 28);
  if (game.state !== 'play') drawButton(ctx, app.font, '开始包', view.button);
  else if (game.phase === 'roll' && game.skin >= 0.5) drawButton(ctx, app.font, '皮好了', view.button);
  else if (game.phase === 'fillin' && game.fillAmt > 0) drawButton(ctx, app.font, '去捏褶', view.button);
  else if (game.phase === 'pleat') drawButton(ctx, app.font, '包好了', view.button);
}

function drawResult(ctx, app, view) {
  const tier = result();
  const raw = game.pot.filter(function (d) { return d.cook === 'raw'; }).length;
  const broke = game.pot.filter(function (d) { return d.cook === 'broke'; }).length;
  ctx.fillStyle = tier.color;
  roundRect(ctx, app.box.left + 12, app.box.top + 128, app.box.right - app.box.left - 24, 500, 28); ctx.fill();
  ctx.fillStyle = '#fff8ee'; ctx.font = '52px ' + app.font; ctx.fillText(tier.title, view.cx, app.box.top + 200);
  ctx.font = '28px ' + app.font;
  ctx.fillText('本局 ' + game.score + '    最高 ' + Math.max(app.store.best, game.score), view.cx, app.box.top + 270);
  ctx.fillText(tier.line, view.cx, app.box.top + 330);
  ctx.fillText(fill().name + '    生 ' + raw + '  破 ' + broke, view.cx, app.box.top + 390);
  drawButton(ctx, app.font, '再包一盘', view.button);
}
function drawMini(ctx, font, label, r) {
  ctx.fillStyle = '#f0c070'; roundRect(ctx, r.x, r.y, r.w, r.h, 16); ctx.fill();
  ctx.fillStyle = '#5a2410'; ctx.font = '28px ' + font; ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
}
function drawButton(ctx, font, label, r) {
  ctx.fillStyle = '#f0c070'; roundRect(ctx, r.x, r.y, r.w, r.h, r.h / 2); ctx.fill();
  ctx.fillStyle = '#5a2410'; ctx.font = '40px ' + font; ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
}
