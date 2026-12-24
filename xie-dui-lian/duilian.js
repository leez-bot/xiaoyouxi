// 写对联：选题、蘸墨、写上联、对下联、写横批、张贴。
const PAIRS = [
  { name: '四字', up: '春回大地', down: '福满人间', wrong: ['花开富贵', '年年有余'], banner: '万象新', base: 1 },
  { name: '五字', up: '天增岁月人', down: '春满乾坤福', wrong: ['花开迎春到', '门前爆竹声'], banner: '迎春', base: 1.15 },
  { name: '七字', up: '一帆风顺年年好', down: '万事如意步步高', wrong: ['爆竹声中一岁除', '春风送暖入屠苏'], banner: '吉祥', base: 1.3 },
];

export const game = {
  state: 'ready', score: 0, pick: 0, phase: 'pick', ink: 0, hint: '三副里选一副',
  char: 0, stroke: 0, miss: 0, badChars: 0, rewrite: 1, lowerOk: false, hangSkew: 0,
  written: [], newBest: false, drips: 0, maxScore: 1, donePairs: 0, trail: null,
};

function pair() { return PAIRS[game.pick]; }
function charsOf(text) { return text.split(''); }
function strokesFor(ch) { return 2 + (ch.charCodeAt(0) % 2); }

function beginWrite() {
  game.phase = 'ink';
  game.ink = 0;
  game.char = 0;
  game.stroke = 0;
  game.miss = 0;
  game.badChars = 0;
  game.rewrite = 1;
  game.lowerOk = false;
  game.hangSkew = 0;
  game.drips = 0;
  game.written = [];
  game.maxScore = estimateMax();
  game.hint = '点砚台蘸墨。墨少字虚，蘸多了会滴';
}

function estimateMax() {
  const p = pair();
  let strokes = 0;
  charsOf(p.up + p.banner).forEach(function (ch) { strokes += strokesFor(ch); });
  return Math.round((strokes * 8 + charsOf(p.up + p.banner).length * 12 + 40 + 24 + 20) * p.base);
}

export function start() {
  Object.assign(game, { state: 'play', score: 0, pick: 0, phase: 'pick', newBest: false, donePairs: 0, hint: '选一副，短的稳，长的分高' });
}

function finish(store) {
  game.state = 'over';
  game.phase = 'over';
  game.newBest = game.score > store.best;
  store.recordBest(game.score);
}

export function result() {
  const ratio = game.maxScore ? game.score / Math.max(game.maxScore, 1) : 0;
  // 多副时按累计分和已写副数的平均完成度
  const denom = Math.max(1, game.donePairs) * (game.maxScore || 1);
  const r = game.donePairs ? game.score / denom : ratio;
  if (r >= 0.9) return { title: '一副成', line: '红纸、黑字、门框都正。', color: '#a32020', stamp: '成' };
  if (r >= 0.7) return { title: '对得上', line: '上下联站齐了，可以给家里看。', color: '#c4332a', stamp: '对' };
  if (r >= 0.4) return { title: '贴上了', line: '门上有字了，横批再收一收。', color: '#c45c3a', stamp: '贴' };
  return { title: '墨还生', line: '字还在格子边上，再蘸一次就稳了。', color: '#6a3030', stamp: '生' };
}

export function tick() { return game.state === 'play'; }

export function layout(box) {
  const width = box.right - box.left;
  const cx = (box.left + box.right) / 2;
  const buttonW = Math.min(340, width - 24);
  return {
    cx: cx, box: box,
    ink: { x: box.left + 12, y: box.top + 140, w: 120, h: 72 },
    paper: { x: cx - 70, y: box.top + 230, w: 140, h: 420 },
    choices: [0, 1, 2].map(function (i) {
      return { x: box.left + 8, y: box.top + 200 + i * 100, w: width - 16, h: 84 };
    }),
    button: { x: cx - buttonW / 2, y: box.bottom - 124, w: buttonW, h: 96 },
  };
}
export function inside(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

function currentText() {
  if (game.phase === 'upper' || game.phase === 'ink') return pair().up;
  if (game.phase === 'banner' || game.phase === 'hang') return pair().banner;
  return pair().up;
}

function strokeTarget(view, strokeIndex) {
  const paper = view.paper;
  const n = strokesFor(charsOf(currentText())[game.char] || '春');
  const y = paper.y + 40 + game.char * 52 + strokeIndex * 14;
  const x = paper.x + 30 + (strokeIndex % 2) * 70;
  return { x: x, y: Math.min(paper.y + paper.h - 24, y), n: n };
}

function addStroke(neat) {
  let gain = 8;
  if (game.ink <= 0) gain = 3;
  if (game.drips) gain = Math.max(2, gain - 3);
  if (!neat) gain = 0;
  game.score += Math.round(gain * pair().base);
  game.stroke += 1;
  game.miss = 0;
  const need = strokesFor(charsOf(currentText())[game.char]);
  if (game.stroke >= need) {
    if (neat) game.score += Math.round(12 * pair().base);
    game.written.push({ ch: charsOf(currentText())[game.char], bad: false });
    game.char += 1;
    game.stroke = 0;
    game.ink = Math.max(0, game.ink - 1);
    const text = currentText();
    if (game.char >= charsOf(text).length) {
      if (game.phase === 'upper') {
        game.phase = 'lower';
        game.hint = '下联空着，三句里选能对上的';
      } else {
        game.score += 24;
        game.phase = 'hang';
        game.hint = '看左右齐不齐，再贴出去';
      }
    } else game.hint = '下一字，先看墨够不够';
  }
}

function missStroke() {
  game.miss += 1;
  game.hint = '墨点歪在字外';
  if (game.miss >= 3) {
    game.badChars += 1;
    game.written.push({ ch: charsOf(currentText())[game.char], bad: true });
    game.char += 1;
    game.stroke = 0;
    game.miss = 0;
    game.hint = '这一字写走了';
    if (game.badChars >= 3) {
      game.phase = 'hang';
      game.hint = '写走三字，提前收卷';
    } else if (game.char >= charsOf(currentText()).length) {
      if (game.phase === 'upper') { game.phase = 'lower'; game.hint = '下联空着，选一句'; }
      else { game.phase = 'hang'; game.hint = '可以贴出去了'; }
    }
  }
}

function hang(store, skew) {
  game.hangSkew = skew;
  if (skew < 0.18) game.score += Math.round(20 * pair().base);
  else if (skew < 0.4) game.score += Math.round(8 * pair().base);
  game.donePairs += 1;
  if (game.donePairs >= 3) finish(store);
  else {
    game.phase = 'pick';
    game.hint = '这一副贴上了。再选一副，或看结算前继续';
    // 写完一副也可以结束：点下方按钮在 pick 且 donePairs>0 时结束
  }
}

export function onFeedTap(store, view, p) {
  if (game.state !== 'play') { if (inside(p, view.button)) start(); return; }
  if (game.phase === 'pick') {
    if (game.donePairs > 0 && inside(p, view.button)) { finish(store); return; }
    view.choices.forEach(function (c, i) {
      if (inside(p, c)) { game.pick = i; beginWrite(); }
    });
    return;
  }
  if (game.phase === 'ink' || game.phase === 'upper' || game.phase === 'banner') {
    if (inside(p, view.ink)) {
      game.ink += 1;
      if (game.ink > 2) { game.drips += 1; game.hint = '墨滴到纸上了'; }
      else game.hint = '墨量 ' + game.ink;
      if (game.phase === 'ink') { game.phase = 'upper'; game.hint = '按段落点写上联'; }
      return;
    }
    if (game.phase === 'ink') { game.hint = '先蘸墨'; return; }
    const t = strokeTarget(view, game.stroke);
    if (Math.hypot(p.x - t.x, p.y - t.y) <= 36) addStroke(true);
    else missStroke();
    return;
  }
  if (game.phase === 'lower') {
    const opts = [pair().down].concat(pair().wrong);
    view.choices.forEach(function (c, i) {
      if (!inside(p, c)) return;
      if (opts[i] === pair().down) {
        game.lowerOk = true;
        game.score += 40;
        game.phase = 'banner';
        game.char = 0; game.stroke = 0;
        game.hint = '下联对上了，接着写横批';
      } else if (game.rewrite > 0) {
        game.rewrite -= 1;
        game.hint = '这句对不上，还可以重写一次';
      } else {
        game.lowerOk = false;
        game.phase = 'banner';
        game.char = 0; game.stroke = 0;
        game.hint = '下联按错联计，对仗分没有了';
      }
    });
    return;
  }
  if (game.phase === 'hang' && inside(p, view.button)) hang(store, 0.05);
}

export function onDetailDown(store, view, p) {
  if (game.state !== 'play') { if (inside(p, view.button)) start(); return null; }
  if (game.phase === 'hang') return { kind: 'hang', y: p.y };
  if (game.phase === 'upper' || game.phase === 'banner') {
    const t = strokeTarget(view, game.stroke);
    game.trail = { x: p.x, y: p.y };
    return { kind: 'write', x: t.x, y: t.y, sx: p.x, sy: p.y };
  }
  onFeedTap(store, view, p);
  return null;
}
export function onDetailMove(store, view, p, drag) {
  if (drag && drag.kind === 'write') game.trail = { x: p.x, y: p.y };
}
export function onDetailPinch(store, view, pinch) {
  if (game.state !== 'play' || pinch.done || !pinch.start) return;
  const scale = pinch.gap / pinch.start;
  if ((game.phase === 'upper' || game.phase === 'banner') && scale > 1.18) {
    pinch.done = true;
    addStroke(true);
    game.hint = '双指拉开，这一段落进格子';
    return;
  }
  if (game.phase === 'hang' && scale < 0.86) {
    pinch.done = true;
    hang(store, 0.04);
  }
}

export function onDetailUp(store, view, p, drag) {
  if (!drag) return;
  if (drag.kind === 'hang' && game.phase === 'hang') {
    hang(store, Math.min(1, Math.abs(p.y - drag.y) / 80));
  }
  if (drag.kind === 'write' && (game.phase === 'upper' || game.phase === 'banner')) {
    const startNear = Math.hypot(drag.sx - drag.x, drag.sy - drag.y) < 44;
    const dragged = Math.hypot(p.x - drag.sx, p.y - drag.sy) >= 28;
    const endNear = Math.hypot(p.x - drag.x, p.y - drag.y) < 52;
    game.trail = null;
    if (startNear && dragged && endNear) addStroke(true);
    else if (startNear && !dragged) addStroke(false);
    else missStroke();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export function drawScene(ctx, app, detail) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#6e1c1c'; ctx.fillRect(0, 0, app.canvas.width, app.canvas.height);
  if (!app.box) return;
  const view = layout(app.box);
  app.applyDesignTransform(ctx);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe8c8'; ctx.font = '50px ' + app.font;
  ctx.fillText(game.state === 'ready' ? '写对联' : String(game.score), view.cx, app.box.top + 44);
  ctx.font = '26px ' + app.font; ctx.fillStyle = '#f0c8a0';
  ctx.fillText('最高 ' + app.store.best + (game.donePairs ? '    已写 ' + game.donePairs + ' 副' : ''), view.cx, app.box.top + 96);
  if (game.state === 'over') { drawResult(ctx, app, view); return; }

  if (game.phase === 'pick' || game.state === 'ready') {
    PAIRS.forEach(function (item, i) {
      const c = view.choices[i];
      ctx.fillStyle = '#f3d2a0'; roundRect(ctx, c.x, c.y, c.w, c.h, 16); ctx.fill();
      ctx.fillStyle = '#7a1f1f'; ctx.font = '30px ' + app.font;
      ctx.fillText(item.name + '  ' + item.up, c.x + c.w / 2, c.y + c.h / 2);
    });
  } else {
    ctx.fillStyle = '#1a1a1a'; roundRect(ctx, view.ink.x, view.ink.y, view.ink.w, view.ink.h, 16); ctx.fill();
    ctx.fillStyle = '#f0c8a0'; ctx.font = '24px ' + app.font; ctx.fillText('砚台', view.ink.x + 60, view.ink.y + 36);
    ctx.fillStyle = '#c42828'; roundRect(ctx, view.paper.x, view.paper.y, view.paper.w, view.paper.h, 8); ctx.fill();
    ctx.fillStyle = '#2a120c'; ctx.font = '36px ' + app.font;
    game.written.forEach(function (item, i) {
      ctx.globalAlpha = item.bad ? 0.35 : 1;
      ctx.fillText(item.ch, view.paper.x + 70, view.paper.y + 48 + i * 48);
      ctx.globalAlpha = 1;
    });
    if (game.phase === 'upper' || game.phase === 'banner') {
      const t = strokeTarget(view, game.stroke);
      ctx.fillStyle = '#ffe7a0'; ctx.beginPath(); ctx.arc(t.x, t.y, 16, 0, Math.PI * 2); ctx.fill();
      if (detail && game.trail) {
        ctx.strokeStyle = '#2a120c'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(t.x, t.y); ctx.lineTo(game.trail.x, game.trail.y); ctx.stroke();
      }
    }
    if (game.phase === 'lower') {
      const opts = [pair().wrong[0], pair().down, pair().wrong[1]];
      // keep correct not always first: put correct in middle for display but scoring uses [down, wrong0, wrong1]
    }
    if (game.phase === 'lower') {
      [pair().down, pair().wrong[0], pair().wrong[1]].forEach(function (text, i) {
        const c = view.choices[i];
        ctx.fillStyle = '#f3d2a0'; roundRect(ctx, c.x, c.y, c.w, c.h, 16); ctx.fill();
        ctx.fillStyle = '#7a1f1f'; ctx.font = '30px ' + app.font;
        ctx.fillText(text, c.x + c.w / 2, c.y + c.h / 2);
      });
    }
  }
  ctx.fillStyle = '#ffe8c8'; ctx.font = '28px ' + app.font;
  ctx.fillText(game.hint, view.cx, view.button.y - 28);
  if (game.state !== 'play') drawButton(ctx, app.font, '开始写', view.button);
  else if (game.phase === 'hang') drawButton(ctx, app.font, detail ? '拖一下再松手贴上' : '贴正', view.button);
  else if (game.phase === 'pick' && game.donePairs > 0) drawButton(ctx, app.font, '结束并结算', view.button);
}

function drawResult(ctx, app, view) {
  const tier = result();
  ctx.fillStyle = tier.color;
  roundRect(ctx, app.box.left + 12, app.box.top + 128, app.box.right - app.box.left - 24, 500, 28); ctx.fill();
  ctx.fillStyle = '#fff4dc'; ctx.font = '52px ' + app.font; ctx.fillText(tier.title, view.cx, app.box.top + 200);
  ctx.font = '28px ' + app.font;
  ctx.fillText('本局 ' + game.score + '    最高 ' + Math.max(app.store.best, game.score), view.cx, app.box.top + 270);
  ctx.fillText(tier.line, view.cx, app.box.top + 330);
  ctx.fillStyle = '#c42828'; roundRect(ctx, view.cx - 40, app.box.top + 370, 80, 200, 6); ctx.fill();
  ctx.fillStyle = '#2a120c'; ctx.font = '28px ' + app.font;
  ctx.fillText(pair().up.slice(0, 2), view.cx, app.box.top + 430);
  drawButton(ctx, app.font, '再写一局', view.button);
}
function drawButton(ctx, font, label, r) {
  ctx.fillStyle = '#f0c070'; roundRect(ctx, r.x, r.y, r.w, r.h, r.h / 2); ctx.fill();
  ctx.fillStyle = '#6e1c1c'; ctx.font = '36px ' + font; ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
}
