// 给长辈拜年：带礼物、问候、作揖、接红包。分数是接到的元数。
const ELDERS = [
  { name: '奶奶', gift: 'flower', greet: 0, hold: 1.6, base: 60 },
  { name: '舅舅', gift: '', greet: 1, hold: 0.8, base: 80 },
  { name: '外公', gift: 'cake', greet: 2, hold: 1.2, base: 70 },
];
const GREETS = ['奶奶过年好，身体安康', '舅舅过年好，万事顺意', '外公过年好，给您拜年'];
const GIFTS = [
  { id: 'none', name: '空手' },
  { id: 'cake', name: '一盒点心' },
  { id: 'flower', name: '一束花' },
];

export const game = {
  state: 'ready', score: 0, index: 0, phase: 'gift', gift: 'none', hint: '出门先带一样东西',
  tries: 0, greetOk: false, greetHalf: false, bowOk: false, bowWin: 0, packT: 0, packOn: false,
  cakeGiven: false, houses: [], newBest: false, cakeX: 0, cakeY: 0, cakeDrag: false,
};

function elder() { return ELDERS[Math.min(game.index, ELDERS.length - 1)]; }

export function start() {
  Object.assign(game, { state: 'play', score: 0, index: 0, phase: 'gift', gift: 'none', newBest: false, hint: '花对奶奶有用，点心对外公有用，舅舅不看礼物' });
  game.houses = [];
}

function finish(store) {
  game.state = 'over';
  game.phase = 'over';
  game.newBest = game.score > store.best;
  store.recordBest(game.score);
}

export function result() {
  const got = game.houses.filter(function (h) { return h.yuan > 0; }).length;
  if (got === 3 && game.score >= 380) return { title: '三家都给满了', line: '礼物、问候、作揖都对上了。', color: '#c42828', stamp: '满' };
  if (got === 3 && game.score >= 280) return { title: '红包都接住了', line: '三家的元数都留在手里。', color: '#d43a2a', stamp: '接' };
  if (got >= 2) return { title: '三家都见了', line: '拜年走完了，作揖和问候还可以再齐一点。', color: '#d9782e', stamp: '见' };
  if (got === 1) return { title: '接到一家', line: '有一个红包留在手里了。另外两家还能再走。', color: '#c9843a', stamp: '一' };
  return { title: '红包收回去了', line: '三家都没接住。下一回先看红包停住的那一下。', color: '#6a3030', stamp: '收' };
}

function enterHouse() {
  game.phase = 'greet';
  game.tries = 0;
  game.greetOk = false;
  game.greetHalf = false;
  game.bowOk = false;
  game.cakeGiven = false;
  game.hint = '进了' + elder().name + '家，选一句问候';
}

function offerPack() {
  game.phase = 'pack';
  let hold = elder().hold;
  if (elder().name === '外公' && !game.cakeGiven) hold = 0.45;
  game.packHold = hold;
  game.packT = hold;
  game.packOn = true;
  game.hint = '红包停住时点中它';
}

function settleHouse(store, caught) {
  let yuan = 0;
  if (caught) {
    yuan = elder().base;
    if (game.greetOk) yuan += game.greetHalf ? 10 : 20;
    if (game.bowOk && game.greetOk) yuan += 20;
    if (elder().name === '奶奶' && game.gift === 'flower') yuan += 20;
    if (elder().name === '外公' && game.cakeGiven) yuan += 30;
    if (game.gift !== elder().gift && elder().gift) yuan = Math.max(elder().base, yuan - 20);
  }
  game.score += yuan;
  game.houses.push({ name: elder().name, yuan: yuan, caught: caught });
  if (game.index >= 2) finish(store);
  else { game.index += 1; game.phase = 'giftwait'; game.hint = '下一家是' + ELDERS[game.index].name; }
}

export function tick(dt, store) {
  if (game.state !== 'play') return false;
  if (game.phase === 'bow') {
    game.bowWin += dt;
    return true;
  }
  if (game.phase === 'pack' && game.packOn) {
    game.packT -= dt;
    if (game.packT <= 0) {
      game.packOn = false;
      settleHouse(store, false);
    }
    return true;
  }
  return game.state === 'play';
}

export function layout(box) {
  const width = box.right - box.left;
  const cx = (box.left + box.right) / 2;
  return {
    cx: cx, box: box,
    gifts: GIFTS.map(function (_, i) { return { x: box.left + 10, y: box.top + 180 + i * 100, w: width - 20, h: 84 }; }),
    greets: GREETS.map(function (_, i) { return { x: box.left + 10, y: box.top + 200 + i * 100, w: width - 20, h: 84 }; }),
    bow: { x: cx - 140, y: box.top + 420, w: 280, h: 90 },
    pack: { x: cx - 70, y: box.top + 400, w: 140, h: 90 },
    cake: { x: box.left + 20, y: box.top + 520, w: 160, h: 72 },
    button: { x: cx - 160, y: box.bottom - 124, w: 320, h: 96 },
  };
}
export function inside(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

export function onFeedTap(store, view, p) {
  if (game.state !== 'play') { if (inside(p, view.button)) start(); return; }
  if (game.phase === 'gift') {
    view.gifts.forEach(function (r, i) { if (inside(p, r)) { game.gift = GIFTS[i].id; enterHouse(); } });
    return;
  }
  if (game.phase === 'giftwait' && inside(p, view.button)) { enterHouse(); return; }
  if (game.phase === 'greet') {
    view.greets.forEach(function (r, i) {
      if (!inside(p, r)) return;
      game.tries += 1;
      if (i === elder().greet) {
        game.greetOk = true;
        game.greetHalf = game.tries > 1;
        game.phase = 'bow';
        game.bowWin = 0;
        game.hint = '提示亮起时点一下作揖';
      } else if (game.tries >= 2) {
        game.greetOk = false;
        game.phase = 'bow';
        game.bowWin = 0;
        game.hint = '两句都没选对，作揖加分没有了';
      } else game.hint = '这句不对，还可以再选一次';
    });
    return;
  }
  if (game.phase === 'bow') {
    if (game.bowWin >= 0.7 && game.bowWin <= 1.6) game.bowOk = true;
    else game.bowOk = false;
    if (elder().name === '外公' && game.gift === 'cake') {
      game.phase = 'cake';
      game.hint = '先把点心递上去';
    } else offerPack();
    return;
  }
  if (game.phase === 'cake' && inside(p, view.cake)) {
    game.cakeGiven = true;
    offerPack();
    return;
  }
  if (game.phase === 'pack' && game.packOn && inside(p, view.pack)) {
    game.packOn = false;
    settleHouse(store, true);
  }
}

export function onDetailDown(store, view, p) {
  if (game.state !== 'play') { if (inside(p, view.button)) start(); return null; }
  if (game.phase === 'bow') return { kind: 'bow', y: p.y };
  if (game.phase === 'pack') return { kind: 'pack' };
  if (game.phase === 'cake') { game.cakeDrag = true; game.cakeX = p.x; game.cakeY = p.y; return { kind: 'cake', x: p.x, y: p.y }; }
  onFeedTap(store, view, p);
  return null;
}
export function onDetailMove(store, view, p, drag) {
  if (drag && drag.kind === 'cake') { game.cakeX = p.x; game.cakeY = p.y; }
  if (drag && drag.kind === 'bow') game.bowPull = Math.max(0, p.y - drag.y);
}
export function onDetailPinch(store, view, pinch) {
  if (game.state !== 'play' || pinch.done || !pinch.start) return;
  const scale = pinch.gap / pinch.start;
  if (game.phase === 'bow' && scale < 0.86) {
    pinch.done = true;
    game.bowOk = game.bowWin >= 0.7 && game.bowWin <= 1.6;
    if (elder().name === '外公' && game.gift === 'cake') {
      game.phase = 'cake';
      game.hint = '把点心拖到外公手里';
    } else offerPack();
    return;
  }
  if (game.phase === 'pack' && game.packOn && scale < 0.86) {
    pinch.done = true;
    game.packOn = false;
    settleHouse(store, true);
  }
}

export function onDetailUp(store, view, p, drag) {
  if (!drag) return;
  if (drag.kind === 'bow') {
    game.bowOk = p.y - drag.y > 50;
    if (elder().name === '外公' && game.gift === 'cake') { game.phase = 'cake'; game.hint = '把点心拖到外公手里'; }
    else offerPack();
  }
  if (drag.kind === 'cake') {
    game.cakeDrag = false;
    game.cakeGiven = p.x > view.cx - 40 || Math.hypot(p.x - drag.x, p.y - drag.y) < 18;
    offerPack();
  }
  if (drag.kind === 'pack' && game.packOn) {
    game.packOn = false;
    settleHouse(store, true);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export function drawScene(ctx, app, detail) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#6e2420'; ctx.fillRect(0, 0, app.canvas.width, app.canvas.height);
  if (!app.box) return;
  const view = layout(app.box);
  app.applyDesignTransform(ctx);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe8c8'; ctx.font = '46px ' + app.font;
  ctx.fillText(game.state === 'ready' ? '给长辈拜年' : String(game.score) + ' 元', view.cx, app.box.top + 44);
  ctx.font = '26px ' + app.font;
  ctx.fillText('最高 ' + app.store.best + ' 元', view.cx, app.box.top + 96);
  if (game.state === 'over') { drawResult(ctx, app, view); return; }
  if (game.state === 'play' && game.phase === 'gift') {
    GIFTS.forEach(function (g, i) {
      const r = view.gifts[i];
      ctx.fillStyle = '#f0c070'; roundRect(ctx, r.x, r.y, r.w, r.h, 16); ctx.fill();
      ctx.fillStyle = '#5a2410'; ctx.font = '32px ' + app.font; ctx.fillText(g.name, r.x + r.w / 2, r.y + r.h / 2);
    });
  }
  if (game.state === 'play' && game.phase !== 'gift') {
    ctx.fillStyle = '#f0c8a0'; ctx.font = '36px ' + app.font;
    ctx.fillText(elder().name, view.cx, app.box.top + 160);
  }
  if (game.phase === 'greet') {
    GREETS.forEach(function (text, i) {
      const r = view.greets[i];
      ctx.fillStyle = '#f0c070'; roundRect(ctx, r.x, r.y, r.w, r.h, 16); ctx.fill();
      ctx.fillStyle = '#5a2410'; ctx.font = '28px ' + app.font; ctx.fillText(text, r.x + r.w / 2, r.y + r.h / 2);
    });
  }
  if (game.phase === 'bow') {
    const lit = game.bowWin >= 0.7 && game.bowWin <= 1.6;
    ctx.fillStyle = lit ? '#ffe08a' : '#8a5040';
    roundRect(ctx, view.bow.x, view.bow.y, view.bow.w, view.bow.h, 16); ctx.fill();
    ctx.fillStyle = '#5a2410'; ctx.font = '30px ' + app.font;
    ctx.fillText(lit ? '现在作揖' : '等长辈抬手', view.cx, view.bow.y + 45);
  }
  if (game.phase === 'cake') {
    const cake = detail && game.cakeDrag ? { x: game.cakeX - 80, y: game.cakeY - 36, w: 160, h: 72 } : view.cake;
    drawButton(ctx, app.font, detail ? '拖过去' : '递点心', cake);
  }
  if (game.phase === 'pack' && game.packOn) {
    ctx.fillStyle = '#e24a32'; roundRect(ctx, view.pack.x, view.pack.y, view.pack.w, view.pack.h, 12); ctx.fill();
    ctx.fillStyle = '#fff4dc'; ctx.font = '28px ' + app.font; ctx.fillText('红包', view.cx, view.pack.y + 45);
  }
  ctx.fillStyle = '#ffe8c8'; ctx.font = '28px ' + app.font;
  ctx.fillText(game.hint, view.cx, view.button.y - 28);
  if (game.state !== 'play') drawButton(ctx, app.font, '出门拜年', view.button);
  else if (game.phase === 'giftwait') drawButton(ctx, app.font, '进下一家', view.button);
}

function drawResult(ctx, app, view) {
  const tier = result();
  ctx.fillStyle = tier.color;
  roundRect(ctx, app.box.left + 12, app.box.top + 128, app.box.right - app.box.left - 24, 520, 28); ctx.fill();
  ctx.fillStyle = '#fff4dc'; ctx.font = '48px ' + app.font; ctx.fillText(tier.title, view.cx, app.box.top + 196);
  ctx.font = '28px ' + app.font;
  ctx.fillText('合计 ' + game.score + ' 元    最高 ' + Math.max(app.store.best, game.score), view.cx, app.box.top + 260);
  ctx.fillText(tier.line, view.cx, app.box.top + 316);
  game.houses.forEach(function (h, i) {
    ctx.fillText(h.name + '  ' + (h.caught ? h.yuan + ' 元' : '红包收回去了  0'), view.cx, app.box.top + 370 + i * 36);
  });
  drawButton(ctx, app.font, '再拜一次', view.button);
}
function drawButton(ctx, font, label, r) {
  ctx.fillStyle = '#f0c070'; roundRect(ctx, r.x, r.y, r.w, r.h, r.h / 2); ctx.fill();
  ctx.fillStyle = '#5a2410'; ctx.font = '36px ' + font; ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
}
