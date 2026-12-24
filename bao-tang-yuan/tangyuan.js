// 包汤圆：选馅、分剂、按窝、收口、搓圆、看火候再捞。
const FILL = [
  { id: 'sesame', name: '芝麻', mul: 1 },
  { id: 'peanut', name: '花生', mul: 1.1 },
  { id: 'bean', name: '豆沙', mul: 1.2 },
];

export const game = {
  state: 'ready', score: 0, fill: 0, phase: 'fill', hint: '芝麻好收口，豆沙分高也更容易挤出',
  balls: [], pick: -1, well: 0, seals: 0, rolls: 0, leak: false, made: 0,
  pot: [], newBest: false,
};

function fill() { return FILL[game.fill]; }
function mul(n, small) { return Math.round(n * fill().mul * (small ? 1.25 : 1)); }

export function start() {
  Object.assign(game, { state: 'play', score: 0, phase: 'fill', made: 0, newBest: false });
  game.balls = [0, 1, 2, 3, 4, 5].map(function (i) { return { i: i, small: i % 2 === 1, used: false }; });
  game.pot = [];
}

function finish(store) {
  game.state = 'over';
  game.newBest = game.score > store.best;
  store.recordBest(game.score);
}

export function result() {
  const s = game.score;
  if (s >= 250) return { title: '颗颗透亮', line: '收口和捞起都赶上了。', color: '#c45c28', stamp: '透' };
  if (s >= 170) return { title: '一碗都圆', line: '六颗都在，多数是透的。', color: '#d9782e', stamp: '圆' };
  if (s >= 90) return { title: '盛进碗了', line: '碗里有汤圆了，圆润还可以再搓一下。', color: '#c9843a', stamp: '碗' };
  return { title: '口没收住', line: '有的馅露出来了。下一碗把口收严。', color: '#6a3a28', stamp: '口' };
}

export function tick(dt, store) {
  if (game.state !== 'play') return false;
  if (game.phase === 'boil') {
    game.pot.forEach(function (d) {
      d.t += dt;
      if (d.cook === 'wait' && d.t > 1 + d.i * 0.3) { d.cook = 'float'; d.ft = 0; }
      else if (d.cook === 'float') {
        d.ft += dt;
        if (d.ft > 1.1) d.cook = 'ready';
        if (d.ft > 2.6) { d.cook = 'crack'; }
      } else if (d.cook === 'ready') {
        d.rt = (d.rt || 0) + dt;
        if (d.rt > 1.5) d.cook = 'crack';
      }
    });
    if (game.pot.length && game.pot.every(function (d) { return d.cook === 'done' || d.cook === 'early' || d.cook === 'crack'; })) {
      game.pot.forEach(function (d) {
        let g = d.cook === 'done' ? 22 : d.cook === 'early' ? 6 : 4;
        if (d.leak) g = Math.round(g / 2);
        game.score += mul(g, d.small);
      });
      finish(store);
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
    fills: FILL.map(function (_, i) { return { x: box.left + 10, y: box.top + 180 + i * 110, w: width - 20, h: 92 }; }),
    balls: [0, 1, 2, 3, 4, 5].map(function (i) {
      return { x: box.left + 16 + (i % 3) * ((width - 32) / 3), y: box.top + 200 + Math.floor(i / 3) * 140, w: (width - 56) / 3, h: 110 };
    }),
    well: { x: cx - 90, y: box.top + 340, w: 180, h: 180 },
    button: { x: cx - 160, y: box.bottom - 124, w: 320, h: 96 },
    pot: [0, 1, 2, 3, 4, 5].map(function (i) {
      return { x: box.left + 16 + (i % 3) * ((width - 32) / 3), y: box.top + 230 + Math.floor(i / 3) * 140, w: (width - 56) / 3, h: 110 };
    }),
  };
}
export function inside(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

function afterBall(store) {
  game.made += 1;
  if (game.made >= 6) {
    game.phase = 'boil';
    game.pot = game.balls.filter(function (b) { return b.used && !b.lost; }).map(function (b, i) {
      return { i: i, t: 0, cook: 'wait', small: b.small, leak: b.leak, round: b.round };
    });
    game.balls.forEach(function (b) {
      if (!b.used || b.lost) return;
      let s = 0;
      if (b.wellOk) s += 14;
      if (!b.leak) s += 18;
      if (b.round) s += 16;
      game.score += mul(s, b.small);
    });
    game.hint = '浮起来先别捞，提示亮了再点';
    if (!game.pot.length) finish(store);
  } else {
    game.phase = 'pick';
    game.hint = '再点一个剂子';
  }
}

export function onFeedTap(store, view, p) {
  if (game.state !== 'play') { if (inside(p, view.button)) start(); return; }
  if (game.phase === 'fill') {
    view.fills.forEach(function (r, i) { if (inside(p, r)) { game.fill = i; game.phase = 'pick'; game.hint = '大剂好包分低，小剂皮薄分高'; } });
    return;
  }
  if (game.phase === 'pick') {
    view.balls.forEach(function (r, i) {
      if (!inside(p, r) || game.balls[i].used) return;
      game.pick = i;
      game.balls[i].used = true;
      game.well = 0; game.seals = 0; game.rolls = 0; game.leak = false;
      game.phase = 'well';
      game.hint = '点中间按窝。浅了放不进，深了底会透';
    });
    return;
  }
  if (game.phase === 'well' && inside(p, view.well)) {
    game.well += 1;
    if (game.well >= 4) {
      game.balls[game.pick].lost = true;
      game.hint = '窝底按透了';
      afterBall(store);
    } else game.hint = '窝深 ' + game.well + '，合适就点放馅';
    return;
  }
  if (game.phase === 'well' && game.well > 0 && inside(p, view.button)) {
    const need = fill().id === 'bean' ? 2 : 1;
    game.balls[game.pick].wellOk = game.well >= need && game.well <= 3;
    game.phase = 'seal';
    game.hint = '点一下放馅，再点三下收口';
    return;
  }
  if (game.phase === 'seal') {
    if (game.seals === 0) { game.seals = 1; game.hint = '再点两下收口'; return; }
    game.seals += 1;
    if (game.seals >= 4) {
      game.balls[game.pick].leak = game.leak;
      game.phase = 'roll';
      game.hint = '点三下搓圆，少了尖，多了扁';
    }
    return;
  }
  if (game.phase === 'roll') {
    game.rolls += 1;
    if (game.rolls >= 3 || inside(p, view.button)) {
      game.balls[game.pick].round = game.rolls === 3;
      afterBall(store);
    } else game.hint = '搓了 ' + game.rolls + ' 下';
    return;
  }
  if (game.phase === 'boil') {
    view.pot.forEach(function (r, i) {
      const d = game.pot[i];
      if (!d || !inside(p, r)) return;
      if (d.cook === 'ready') d.cook = 'done';
      else if (d.cook === 'float' || d.cook === 'wait') d.cook = 'early';
    });
  }
}

export function onDetailDown(store, view, p) {
  if (game.state !== 'play') { if (inside(p, view.button)) start(); return null; }
  if (game.phase === 'well') return { kind: 'well', y: p.y };
  if (game.phase === 'seal') return { kind: 'seal', x: p.x };
  if (game.phase === 'roll') return { kind: 'roll', x: p.x, y: p.y };
  if (game.phase === 'boil') return { kind: 'scoop' };
  onFeedTap(store, view, p);
  return null;
}
export function onDetailMove(store, view, p, drag) {
  if (drag && drag.kind === 'well') game.well = Math.min(4, Math.max(0, Math.round((p.y - drag.y) / 28)));
}
export function onDetailPinch(store, view, pinch) {
  if (game.state !== 'play' || pinch.done || !pinch.start) return;
  const scale = pinch.gap / pinch.start;
  if (game.phase === 'seal' && scale < 0.86) {
    game.seals = Math.min(4, game.seals + 1);
    pinch.done = true;
    game.hint = '双指向中间挤，口收紧一截';
    if (game.seals >= 4) {
      game.balls[game.pick].leak = game.leak;
      game.phase = 'roll';
      game.hint = '按住转半圈搓圆';
    }
    return;
  }
  if (game.phase === 'roll' && scale > 1.16) {
    pinch.done = true;
    game.rolls = 3;
    game.balls[game.pick].round = true;
    afterBall(store);
  }
}

export function onDetailUp(store, view, p, drag) {
  if (!drag) return;
  if (drag.kind === 'well') {
    if (game.well >= 4) { game.balls[game.pick].lost = true; afterBall(store); }
    else if (game.well > 0) {
      game.balls[game.pick].wellOk = game.well >= (fill().id === 'bean' ? 2 : 1) && game.well <= 3;
      game.phase = 'seal'; game.hint = '按住边缘向中间拢';
    }
  }
  if (drag.kind === 'seal') {
    game.seals = Math.min(4, game.seals + 1);
    if (game.seals >= 4) { game.balls[game.pick].leak = game.leak; game.phase = 'roll'; game.hint = '按住转半圈搓圆'; }
  }
  if (drag.kind === 'roll') {
    const dist = Math.hypot(p.x - drag.x, p.y - drag.y);
    game.rolls = dist > 40 ? 3 : 2;
    game.balls[game.pick].round = game.rolls === 3;
    afterBall(store);
  }
  if (drag.kind === 'scoop') onFeedTap(store, view, p);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export function drawScene(ctx, app, detail) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#5a3424'; ctx.fillRect(0, 0, app.canvas.width, app.canvas.height);
  if (!app.box) return;
  const view = layout(app.box);
  app.applyDesignTransform(ctx);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff4dc'; ctx.font = '50px ' + app.font;
  ctx.fillText(game.state === 'ready' ? '包汤圆' : String(game.score), view.cx, app.box.top + 44);
  ctx.font = '26px ' + app.font;
  ctx.fillText(game.state === 'play' ? ('已包 ' + game.made + '/6    最高 ' + app.store.best) : ('最高 ' + app.store.best), view.cx, app.box.top + 96);
  if (game.state === 'over') { drawResult(ctx, app, view); return; }
  if (game.phase === 'fill') {
    FILL.forEach(function (f, i) {
      const r = view.fills[i];
      ctx.fillStyle = '#f0c070'; roundRect(ctx, r.x, r.y, r.w, r.h, 16); ctx.fill();
      ctx.fillStyle = '#5a2410'; ctx.font = '32px ' + app.font; ctx.fillText(f.name, r.x + r.w / 2, r.y + r.h / 2);
    });
  }
  if (game.phase === 'pick') {
    view.balls.forEach(function (r, i) {
      ctx.fillStyle = game.balls[i].used ? 'rgba(255,255,255,0.15)' : '#f3e0c0';
      roundRect(ctx, r.x, r.y, r.w, r.h, 16); ctx.fill();
      ctx.fillStyle = '#5a2410'; ctx.font = '26px ' + app.font;
      ctx.fillText(game.balls[i].used ? '已用' : (game.balls[i].small ? '小剂' : '大剂'), r.x + r.w / 2, r.y + r.h / 2);
    });
  }
  if (game.phase === 'well' || game.phase === 'seal' || game.phase === 'roll') {
    ctx.fillStyle = '#f3e0c0';
    ctx.beginPath(); ctx.arc(view.cx, view.well.y + 90, 80, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c9843a';
    ctx.beginPath(); ctx.arc(view.cx, view.well.y + 90, 18 + game.well * 8, 0, Math.PI * 2); ctx.fill();
  }
  if (game.phase === 'boil') {
    view.pot.forEach(function (r, i) {
      const d = game.pot[i];
      if (!d) return;
      ctx.fillStyle = d.cook === 'ready' ? '#ffe08a' : '#f3e0c0';
      roundRect(ctx, r.x, r.y, r.w, r.h, 16); ctx.fill();
      ctx.fillStyle = '#5a2410'; ctx.font = '24px ' + app.font;
      ctx.fillText(d.cook === 'ready' ? '皮透了' : d.cook, r.x + r.w / 2, r.y + 54);
    });
  }
  ctx.fillStyle = '#fff4dc'; ctx.font = '28px ' + app.font;
  ctx.fillText(game.hint, view.cx, view.button.y - 28);
  if (game.state !== 'play') drawButton(ctx, app.font, '开始包', view.button);
  else if (game.phase === 'well' && game.well > 0) drawButton(ctx, app.font, '放馅', view.button);
  else if (game.phase === 'roll') drawButton(ctx, app.font, '搓好了', view.button);
}

function drawResult(ctx, app, view) {
  const tier = result();
  ctx.fillStyle = tier.color;
  roundRect(ctx, app.box.left + 12, app.box.top + 128, app.box.right - app.box.left - 24, 480, 28); ctx.fill();
  ctx.fillStyle = '#fff8ee'; ctx.font = '52px ' + app.font; ctx.fillText(tier.title, view.cx, app.box.top + 200);
  ctx.font = '28px ' + app.font;
  ctx.fillText('本局 ' + game.score + '    最高 ' + Math.max(app.store.best, game.score), view.cx, app.box.top + 270);
  ctx.fillText(tier.line, view.cx, app.box.top + 330);
  ctx.fillText(fill().name, view.cx, app.box.top + 390);
  drawButton(ctx, app.font, '再包一碗', view.button);
}
function drawButton(ctx, font, label, r) {
  ctx.fillStyle = '#f0c070'; roundRect(ctx, r.x, r.y, r.w, r.h, r.h / 2); ctx.fill();
  ctx.fillStyle = '#5a2410'; ctx.font = '40px ' + font; ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
}
