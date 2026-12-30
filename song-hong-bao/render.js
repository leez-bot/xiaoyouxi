// 画面：布局、角色姿态补间、红包、HUD、气泡、粒子、轮间横幅和结算。
// 只用标准 Canvas 2D；不每帧建渐变、不用 shadowBlur、clip、filter。

import { image } from './assets.js';
import { LADDER, REL_BY_KEY, FACTIONS } from './data.js';

const MIN_HIT = 88;
const RED = '#C8102E';
const DEEP_RED = '#8E0E1F';
const GOLD = '#F4C15D';
const BRIGHT_GOLD = '#FFE08A';
const CREAM = '#FFF1D6';
const INK = '#3A1F14';

// ---------------- 布局 ----------------
export function layout(box, detail, rel, mode) {
  const bw = box.right - box.left;
  const bh = box.bottom - box.top;
  const cx = (box.left + box.right) / 2;
  const relH = Math.min(900, bh * 0.92);
  const relTop = box.top + bh * 0.22;
  const anchor = rel ? rel.anchor : 0.4;
  const handsY = relTop + anchor * relH;
  const pocketTop = box.top + bh * 0.74;
  const pocket = { x: box.left, y: pocketTop, w: Math.max(MIN_HIT * 2, bw * 0.44), h: box.bottom - 12 - pocketTop };
  const pushTop = relTop + relH * 0.04;
  const pushBottom = Math.min(handsY + 140, pocketTop - 8);
  const push = { x: Math.max(box.left, cx - 170), y: pushTop, w: Math.min(340, bw), h: pushBottom - pushTop };
  // 结算只留「再去拜年」，Feed 的「进详情玩」让开，避免两个按钮叠在一起
  const entry = detail || mode === 'result' ? null : { x: box.right - 190, y: box.bottom - 40 - MIN_HIT, w: 190, h: MIN_HIT };
  const again = { x: cx - 140, y: box.bottom - 40 - MIN_HIT, w: 280, h: MIN_HIT };
  return {
    box: box, bw: bw, bh: bh, cx: cx, relH: relH, relTop: relTop, handsY: handsY,
    pocket: pocket, push: push, entry: entry, again: again, detail: detail,
    momX: Math.min(box.left + bw * 0.16, 130),
    hand: { x: box.left + bw * 0.78, y: box.top + bh * 0.83 },
  };
}

export function candidateSlots(view, count) {
  const b = view.box;
  const slotW = view.bw / count;
  const top = b.top + view.bh * 0.2;
  const bottom = b.top + view.bh * 0.86;
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push({ x: b.left + slotW * i, y: top, w: slotW, h: bottom - top, cx: b.left + slotW * (i + 0.5) });
  }
  return out;
}

export function inRect(p, r) {
  return !!r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

// ---------------- 小工具 ----------------
function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function heart(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.35);
  ctx.bezierCurveTo(x, y, x - s * 0.5, y, x - s * 0.5, y + s * 0.35);
  ctx.bezierCurveTo(x - s * 0.5, y + s * 0.65, x, y + s * 0.85, x, y + s);
  ctx.bezierCurveTo(x, y + s * 0.85, x + s * 0.5, y + s * 0.65, x + s * 0.5, y + s * 0.35);
  ctx.bezierCurveTo(x + s * 0.5, y, x, y, x, y + s * 0.35);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, fontFamily, opts) {
  opts = opts || {};
  ctx.font = (opts.weight || '') + ' ' + size + 'px ' + fontFamily;
  ctx.textAlign = opts.align || 'center';
  ctx.textBaseline = opts.baseline || 'middle';
  if (opts.stroke) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = opts.strokeWidth || Math.max(4, size * 0.18);
    ctx.strokeStyle = opts.stroke;
    ctx.strokeText(str, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, maxW) {
  const lines = [];
  let line = '';
  for (const ch of str) {
    if (ctx.measureText(line + ch).width > maxW && line) {
      lines.push(line);
      line = ch;
    } else {
      line += ch;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function ease(t) {
  t = Math.max(0, Math.min(1, t));
  return 1 - (1 - t) * (1 - t) * (1 - t);
}

function backOut(t) {
  t = Math.max(0, Math.min(1, t));
  const c = 1.9;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
}

function drawImageFit(ctx, img, cx, top, h, flip, alpha) {
  if (!img) return null;
  const w = img.width / img.height * h;
  ctx.save();
  if (alpha !== undefined) ctx.globalAlpha *= alpha;
  if (flip) {
    ctx.translate(cx, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(img, -w / 2, top, w, h);
  } else {
    ctx.drawImage(img, cx - w / 2, top, w, h);
  }
  ctx.restore();
  return { x: cx - w / 2, y: top, w: w, h: h };
}

// 背景图里地板和墙的交界线（占图高比例），人物脚要踩在这条线以下
const FLOOR_LINE = { 'bg-hallway': 0.685, 'bg-livingroom': 0.61 };

// 背景铺满整个视口（含设计区外露出的部分），不留黑边；返回地板线的设计坐标
function drawBackground(ctx, app, name) {
  const img = image(name) || image('bg-hallway');
  const b = app.bleed;
  const vw = app.W + b.left + b.right;
  const vh = app.H + b.top + b.bottom;
  ctx.fillStyle = '#5A2A1A';
  ctx.fillRect(-b.left, -b.top, vw, vh);
  const s = img ? Math.max(vw / img.width, vh / img.height) : vh / 1560;
  const dh = (img ? img.height : 1560) * s;
  const top = (app.H - dh) / 2;
  if (img) {
    const dw = img.width * s;
    ctx.drawImage(img, (app.W - dw) / 2, top, dw, dh);
  }
  return top + dh * (FLOOR_LINE[name] || 0.685);
}

// ---------------- 粒子和飘字（上限 60） ----------------
const fx = { parts: [], pops: [], shake: 0, flash: 0, flashColor: '', zoom: 0, pocketGlow: 0, glare: 0, envFly: null };

export function resetFx() {
  fx.parts.length = 0;
  fx.pops.length = 0;
  fx.shake = 0;
  fx.flash = 0;
  fx.zoom = 0;
  fx.pocketGlow = 0;
  fx.glare = 0;
  fx.envFly = null;
}

function burst(x, y, n, kind) {
  for (let i = 0; i < n && fx.parts.length < 60; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 260 + Math.random() * 420;
    fx.parts.push({
      x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 260,
      life: 0, max: 0.8 + Math.random() * 0.5, kind: kind,
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14,
      color: kind === 'confetti' ? (Math.random() < 0.5 ? RED : GOLD) : GOLD,
      size: kind === 'coin' ? 14 + Math.random() * 8 : 8 + Math.random() * 8,
    });
  }
}

function pop(str, x, y, color, size) {
  fx.pops.push({ str: str, x: x, y: y, color: color, size: size || 40, life: 0, max: 1.1 });
}

export function spawnFx(ev, view, g) {
  const envX = view.cx;
  const envY = view.handsY;
  if (ev.kind === 'perfect') {
    burst(envX, envY, 16, 'coin');
    if (ev.tussleWin) {
      pop('推得漂亮', envX, raisedEnvelopeTop(g, view) - 52, BRIGHT_GOLD, 42);
    } else {
      pop('推得漂亮', envX + 148, envY - 28, BRIGHT_GOLD, 42);
    }
    fx.shake = 0.18;
    fx.flash = 0.12;
    fx.flashColor = 'rgba(255,224,138,';
  } else if (ev.kind === 'push') {
    burst(envX, envY, 6, 'confetti');
    fx.shake = 0.1;
  } else if (ev.kind === 'whiff') {
    pop('推空', envX + 90, envY - 40, '#E8E0D0', 36);
  } else if (ev.kind === 'raise') {
    burst(envX, envY, 14, 'coin');
    burst(envX, envY, 12, 'confetti');
    pop('¥' + ev.yuan, envX, raisedEnvelopeTop(g, view) - 128, BRIGHT_GOLD, 60);
    fx.shake = 0.22;
    fx.zoom = 0.35;
  } else if (ev.kind === 'pocket') {
    const p = view.pocket;
    fx.envFly = { t: 0, from: { x: envX, y: envY }, to: { x: p.x + p.w * 0.5, y: p.y + p.h * 0.35 } };
    fx.pocketGlow = 0.9;
    setTimeout(function () {
      burst(p.x + p.w * 0.5, p.y + p.h * 0.35, 14, 'coin');
      pop('+' + ev.yuan + ' 元', p.x + p.w * 0.6, p.y - 10, BRIGHT_GOLD, 50);
    }, 260);
  } else if (ev.kind === 'glare') {
    fx.glare = 0.6;
    fx.flash = 0.25;
    fx.flashColor = 'rgba(70,100,170,';
  } else if (ev.kind === 'grab') {
    fx.shake = 0.25;
    pop('最后一拽', envX, envY - 140, '#FFB4A0', 46);
  }
  if (ev.kind === 'manners' && ev.delta) {
    pop((ev.delta > 0 ? '+' : '') + ev.delta + ' 礼数', view.box.left + 92, view.box.top + 108,
      ev.delta > 0 ? '#9BE07A' : '#FF8A7A', 30);
  }
}

export function tickFx(dt) {
  for (let i = fx.parts.length - 1; i >= 0; i--) {
    const p = fx.parts[i];
    p.life += dt;
    p.vy += 1100 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
    if (p.life > p.max) fx.parts.splice(i, 1);
  }
  for (let i = fx.pops.length - 1; i >= 0; i--) {
    fx.pops[i].life += dt;
    if (fx.pops[i].life > fx.pops[i].max) fx.pops.splice(i, 1);
  }
  fx.shake = Math.max(0, fx.shake - dt);
  fx.flash = Math.max(0, fx.flash - dt);
  fx.zoom = Math.max(0, fx.zoom - dt);
  fx.pocketGlow = Math.max(0, fx.pocketGlow - dt);
  fx.glare = Math.max(0, fx.glare - dt);
  if (fx.envFly) {
    fx.envFly.t += dt;
    if (fx.envFly.t > 0.4) fx.envFly = null;
  }
}

function drawParticles(ctx, font, hidePops) {
  fx.parts.forEach(function (p) {
    const a = 1 - p.life / p.max;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    if (p.kind === 'coin') {
      ctx.fillStyle = '#B8862B';
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.ellipse(0, -1, p.size * 0.78, p.size * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    }
    ctx.restore();
  });
  if (hidePops) return;
  fx.pops.forEach(function (p) {
    const t = p.life / p.max;
    const s = t < 0.15 ? 0.6 + t / 0.15 * 0.6 : 1.2 - Math.min(0.2, (t - 0.15));
    ctx.save();
    ctx.globalAlpha = t > 0.7 ? (1 - t) / 0.3 : 1;
    text(ctx, p.str, p.x, p.y - t * 70, p.size * s, p.color, font, { stroke: INK, strokeWidth: 8 });
    ctx.restore();
  });
}

// ---------------- 红包 ----------------
function drawEnvelope(ctx, x, y, scale, layers, font, rot) {
  const w = 120 * scale;
  const h = 160 * scale;
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  for (let i = layers - 1; i >= 0; i--) {
    const ox = i * 10 * scale;
    const oy = -i * 12 * scale;
    ctx.fillStyle = INK;
    rr(ctx, -w / 2 + ox - 4, -h / 2 + oy - 4, w + 8, h + 8, 14 * scale);
    ctx.fill();
    ctx.fillStyle = i === 0 ? RED : DEEP_RED;
    rr(ctx, -w / 2 + ox, -h / 2 + oy, w, h, 12 * scale);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.moveTo(-w / 2 + ox, -h / 2 + oy + h * 0.28);
    ctx.quadraticCurveTo(ox, -h / 2 + oy + h * 0.46, w / 2 + ox, -h / 2 + oy + h * 0.28);
    ctx.lineTo(w / 2 + ox, -h / 2 + oy + h * 0.2);
    ctx.quadraticCurveTo(ox, -h / 2 + oy + h * 0.38, -w / 2 + ox, -h / 2 + oy + h * 0.2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(0, -h * 0.08, 30 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 3 * scale;
  ctx.strokeStyle = '#B8862B';
  ctx.stroke();
  text(ctx, '福', 0, -h * 0.08 + 2 * scale, 38 * scale, DEEP_RED, font);
  ctx.restore();
}

function drawAmountTag(ctx, x, y, yuan, font, scale) {
  const str = '¥' + yuan;
  ctx.font = (36 * scale) + 'px ' + font;
  const w = ctx.measureText(str).width + 30 * scale;
  ctx.fillStyle = INK;
  rr(ctx, x - w / 2 - 3, y - 25 * scale - 3, w + 6, 50 * scale + 6, 14 * scale);
  ctx.fill();
  ctx.fillStyle = GOLD;
  rr(ctx, x - w / 2, y - 25 * scale, w, 50 * scale, 12 * scale);
  ctx.fill();
  text(ctx, str, x, y + 2 * scale, 36 * scale, DEEP_RED, font);
}

// ---------------- 气泡 ----------------
function measureBubble(ctx, str, maxW, size, font) {
  ctx.font = size + 'px ' + font;
  const lines = wrap(ctx, str, Math.max(24, maxW - 36));
  const w = Math.min(maxW, Math.max.apply(null, lines.map(function (l) { return ctx.measureText(l).width; })) + 36);
  const h = lines.length * (size + 8) + 22;
  return { w: w, h: h, lines: lines, size: size };
}

function bubble(ctx, str, x, y, maxW, font, opts) {
  opts = opts || {};
  const size = opts.size || 30;
  const measured = measureBubble(ctx, str, maxW, size, font);
  const lines = measured.lines;
  const w = measured.w;
  const h = measured.h;
  let left = x - w / 2;
  if (opts.minX !== undefined) left = Math.max(opts.minX, left);
  if (opts.maxX !== undefined) left = Math.min(opts.maxX - w, left);
  const top = y - h;
  ctx.fillStyle = INK;
  rr(ctx, left - 3, top - 3, w + 6, h + 6, 22);
  ctx.fill();
  ctx.fillStyle = opts.fill || CREAM;
  rr(ctx, left, top, w, h, 20);
  ctx.fill();
  const tx = Math.max(left + 24, Math.min(left + w - 24, opts.tailX !== undefined ? opts.tailX : x));
  const tail = opts.tail === undefined ? 18 : opts.tail;
  ctx.beginPath();
  ctx.moveTo(tx - 12, top + h - 1);
  ctx.lineTo(tx, top + h + tail);
  ctx.lineTo(tx + 12, top + h - 1);
  ctx.closePath();
  ctx.fill();
  lines.forEach(function (l, i) {
    text(ctx, l, left + w / 2, top + 11 + (size + 8) * i + size / 2 + 2, size, opts.color || INK, font);
  });
  return { left: left, top: top, w: w, h: h, bottom: top + h };
}

// 妈妈气泡、亲戚气泡和大字各占一块，并排不下就上下错开。
function layoutPlayCopy(ctx, g, view, font, display, envTop) {
  const b = view.box;
  const speechTop = b.top + 114;
  const gap = 10;
  const tail = 8;
  let momMax = Math.min(320, view.bw - 8);
  let relMax = Math.min(280, view.bw * 0.72);
  let mom = g.momBubble ? measureBubble(ctx, g.momBubble.text, momMax, 24, font) : null;
  let rel = g.bubble ? measureBubble(ctx, g.bubble.text, relMax, 28, font) : null;
  let stacked = false;
  if (mom && rel) {
    let size = 24;
    momMax = Math.ceil(view.bw * 0.58);
    relMax = view.bw - momMax - gap;
    mom = measureBubble(ctx, g.momBubble.text, momMax, size, font);
    rel = measureBubble(ctx, g.bubble.text, relMax, size, font);
    while (size > 16 && (mom.lines.length > 1 || rel.lines.length > 1 || mom.w + rel.w + gap > view.bw)) {
      size -= 1;
      mom = measureBubble(ctx, g.momBubble.text, momMax, size, font);
      rel = measureBubble(ctx, g.bubble.text, relMax, size, font);
    }
    stacked = mom.w + rel.w + gap > view.bw;
    if (stacked) {
      momMax = Math.min(340, view.bw - 8);
      relMax = Math.min(300, view.bw * 0.78);
      mom = measureBubble(ctx, g.momBubble.text, momMax, 24, font);
      rel = measureBubble(ctx, g.bubble.text, relMax, 26, font);
    }
  }
  let speechBottom = speechTop;
  const slots = { mom: null, rel: null, hint: null };
  const awayImg = view.momAwayPending ? image('mom-away') : null;
  const away = awayImg ? momAwayPlace(view, awayImg) : null;
  const momTail = away ? away.headX : view.momX + 24;
  if (mom && rel && !stacked) {
    const rowH = Math.max(mom.h, rel.h);
    if (away) {
      slots.mom = {
        x: b.right - mom.w / 2, y: speechTop + mom.h, maxW: momMax, size: mom.size,
        tailX: momTail, minX: b.right - mom.w, maxX: b.right,
      };
      slots.rel = {
        x: b.left + rel.w / 2, y: speechTop + rel.h, maxW: relMax, size: rel.size,
        tailX: view.cx + 10, minX: b.left, maxX: b.left + rel.w,
      };
    } else {
      slots.mom = {
        x: b.left + mom.w / 2, y: speechTop + mom.h, maxW: momMax, size: mom.size,
        tailX: momTail, minX: b.left, maxX: b.left + mom.w,
      };
      slots.rel = {
        x: b.right - rel.w / 2, y: speechTop + rel.h, maxW: relMax, size: rel.size,
        tailX: view.cx + 10, minX: b.right - rel.w, maxX: b.right,
      };
    }
    speechBottom = speechTop + rowH + tail;
  } else {
    if (mom) {
      if (away) {
        slots.mom = {
          x: b.right - mom.w / 2, y: speechTop + mom.h, maxW: momMax, size: mom.size,
          tailX: momTail, minX: b.left, maxX: b.right,
        };
      } else {
        slots.mom = {
          x: b.left + mom.w / 2, y: speechTop + mom.h, maxW: momMax, size: mom.size,
          tailX: momTail, minX: b.left, maxX: b.right,
        };
      }
      speechBottom = speechTop + mom.h + tail;
    }
    if (rel) {
      const relTop = mom ? speechBottom + 8 : speechTop;
      slots.rel = {
        x: Math.min(b.right - rel.w / 2, view.cx + 20 + rel.w / 2), y: relTop + rel.h, maxW: relMax, size: rel.size,
        tailX: view.cx + 10, minX: b.left, maxX: b.right,
      };
      if (away && mom) {
        slots.rel.x = Math.max(b.left + rel.w / 2, view.cx - 20 - rel.w / 2);
      }
      speechBottom = relTop + rel.h + tail;
    }
  }
  if (g.hint && g.phase !== 'tussle') {
    let size = 52;
    ctx.font = size + 'px ' + display;
    let hintW = ctx.measureText(g.hint.text).width + 24;
    while (hintW > view.bw - 8 && size > 32) {
      size -= 2;
      ctx.font = size + 'px ' + display;
      hintW = ctx.measureText(g.hint.text).width + 24;
    }
    let hintH = size + 18;
    const heartsBottom = speechBottom + 40;
    // 红包上沿以上才放教学大字，整块不压「福」
    const envelopeTop = envTop !== undefined ? envTop : view.handsY - 84;
    let minTop = Math.max(speechBottom + 48, heartsBottom + 6);
    let maxBottom = envelopeTop - 28;
    if (minTop + hintH > maxBottom && size > 32) {
      size = 32;
      hintH = size + 18;
    }
    if (minTop + hintH > maxBottom) minTop = Math.max(speechBottom + 8, maxBottom - hintH);
    // 「妈没看！」整块停在红包上沿之上，并避开上方气泡和耐心
    let hintY = view.handsY - 86;
    if (hintY - hintH / 2 < minTop) hintY = minTop + hintH / 2;
    if (hintY + hintH / 2 > maxBottom) hintY = maxBottom - hintH / 2;
    slots.hint = { x: view.cx, y: hintY, size: size, top: hintY - hintH / 2, h: hintH, w: hintW };
  }
  slots.speechBottom = speechBottom;
  slots.tail = tail;
  return slots;
}

// ---------------- 亲戚姿态 ----------------
function relPose(g) {
  const t = g.modeT;
  const ph = g.phase;
  const q = g.pdur > 0 ? Math.min(1, g.pt / g.pdur) : 0;
  const pose = { dx: 0, dy: Math.sin(t * 3.2) * 4, s: 1, sy: 1, flip: false, alpha: 1, rot: 0, env: { dx: 0, dy: 0, s: 1, rot: 0, alpha: 1, show: true } };
  switch (ph) {
    case 'enter':
      pose.s = 0.72 + 0.28 * ease(q);
      pose.dy = -120 * (1 - ease(q));
      pose.dx = 60 * (1 - ease(q));
      pose.alpha = Math.min(1, q * 2);
      break;
    case 'windup':
      pose.sy = 1 - 0.035 * ease(q);
      pose.dy += 12 * ease(q);
      pose.rot = -0.025 * ease(q);
      pose.env.dy = -26 * ease(q);
      pose.env.s = 1 - 0.12 * ease(q);
      pose.env.rot = -0.12 * ease(q);
      break;
    case 'thrust':
      pose.s = 1.04;
      pose.dy += 8;
      pose.env.dy = 150 * q;
      pose.env.dx = -50 * q;
      pose.env.s = 1.05 + 0.55 * q;
      break;
    case 'fake':
      pose.s = 1 + 0.02 * Math.sin(q * Math.PI);
      pose.env.dy = 50 * Math.sin(q * Math.PI);
      pose.env.s = 1 + 0.15 * Math.sin(q * Math.PI);
      break;
    case 'pushed':
      pose.dy -= 18 * (1 - q);
      pose.dx = Math.sin(q * 30) * 8 * (1 - q);
      pose.s = 1 - 0.04 * (1 - q);
      pose.env.dy = -40 * (1 - ease(q));
      pose.env.rot = Math.sin(q * 20) * 0.2 * (1 - q);
      break;
    case 'raise':
      pose.s = 1 + 0.05 * Math.sin(q * Math.PI);
      pose.env.s = q < 0.25 ? 1 + q * 1.6 : 1.4 - (q - 0.25) * 0.53;
      break;
    case 'giveup':
      pose.dy += 22 * ease(q);
      pose.sy = 1 - 0.03 * ease(q);
      pose.rot = 0.03 * ease(q);
      pose.env.dy = -30 * ease(q);
      pose.env.s = 1 - 0.18 * ease(q);
      break;
    case 'leave':
      pose.flip = true;
      pose.dx = 90 * ease(q);
      pose.dy = -150 * ease(q);
      pose.s = 1 - 0.35 * ease(q);
      pose.alpha = 1 - 0.5 * q;
      pose.env.dy = -60;
      pose.env.s = 0.55;
      pose.env.alpha = 0.8;
      break;
    case 'gone':
      pose.flip = true;
      pose.dx = 90;
      pose.dy = -150;
      pose.s = 0.65;
      pose.alpha = 0.5 * (1 - q);
      pose.env.show = false;
      break;
    case 'doze':
      pose.rot = Math.sin(t * 2) * 0.04;
      pose.dy += 10;
      break;
    case 'cupEar':
      pose.rot = 0.06;
      break;
    case 'phone':
      pose.rot = -0.04;
      pose.env.dy = 30;
      pose.env.s = 0.85;
      break;
    case 'sneak':
      pose.s = 1 + 0.1 * ease(q);
      pose.dy += 20 * ease(q);
      pose.env.dy = 260 * ease(q);
      pose.env.dx = -140 * ease(q);
      pose.env.s = 1 - 0.4 * ease(q);
      break;
    case 'tussle':
      pose.dx = Math.sin(t * 38) * 10;
      pose.rot = Math.sin(t * 23) * 0.025;
      pose.env.dy = 60 + Math.sin(t * 31) * 40;
      pose.env.dx = Math.sin(t * 27) * 30;
      pose.env.rot = Math.sin(t * 19) * 0.25;
      break;
    case 'settle':
      pose.dy = -Math.abs(Math.sin(q * Math.PI * 2)) * 18;
      pose.env.show = false;
      break;
  }
  return pose;
}

function drawRelative(ctx, g, view) {
  const img = image('rel-' + g.rel.key);
  const pose = relPose(g);
  const h = view.relH * pose.s;
  const cx = view.cx + pose.dx;
  const top = view.relTop + pose.dy + (view.relH - h) * 0.5;
  ctx.save();
  ctx.translate(cx, top + h);
  ctx.rotate(pose.rot);
  ctx.scale(1, pose.sy);
  ctx.translate(-cx, -(top + h));
  if (img) drawImageFit(ctx, img, cx, top, h, pose.flip, pose.alpha);
  ctx.restore();
  return { pose: pose, cx: cx, top: top, h: h };
}

function envelopeLayers(g) {
  if (!g || !g.f) return 1;
  return Math.min(4, 1 + Math.max(0, g.idx - g.f.start));
}

function envelopeExtent(s, layers, rot) {
  const halfW = 60 * s + (layers - 1) * 10 * s + 4;
  const halfH = 80 * s + (layers - 1) * 12 * s + 4;
  const c = Math.abs(Math.cos(rot || 0));
  const si = Math.abs(Math.sin(rot || 0));
  return { x: halfW * c + halfH * si, y: halfH * c + halfW * si };
}

function liveEnvelope(g, view) {
  if (!g || !g.rel) return { x: view.cx, y: view.handsY, s: 1, top: view.handsY - 84 };
  const pose = relPose(g);
  const relH = view.relH * pose.s;
  const relTop = view.relTop + pose.dy + (view.relH - relH) * 0.5;
  const relCx = view.cx + pose.dx;
  const e = pose.env;
  const y = relTop + g.rel.anchor * relH + e.dy;
  const s = e.s * (relH / view.relH);
  const ext = envelopeExtent(s, envelopeLayers(g), e.rot);
  let top = y - ext.y;
  // 塞到面前时金圈比红包更高，大字要让开圈的上沿
  if (g.phase === 'thrust') top = Math.min(top, y - 104 * s);
  return { x: relCx + e.dx, y: y, s: s, top: top };
}

// 加码时红包放到约 1.4 倍，金额和「推得漂亮」按放大后的上沿再抬高
function raisedEnvelopeTop(g, view) {
  const live = liveEnvelope(g, view);
  const s = Math.max(live.s, 1.4);
  const ext = envelopeExtent(s, envelopeLayers(g), 0);
  return live.y - ext.y;
}

// 彩蛋里红包下移并左右晃，按这一段最高位置留空
function tussleHighestEnvelopeTop(g, view) {
  if (!g || !g.rel) return view.handsY - 70;
  const relH = view.relH;
  const relTop = view.relTop - 4;
  const y = relTop + g.rel.anchor * relH + 20;
  const ext = envelopeExtent(1, envelopeLayers(g), 0.25);
  return y - ext.y;
}

function drawPlayEnvelope(ctx, g, view, rel, font, drag) {
  const e = rel.pose.env;
  if (!e.show || fx.envFly) return;
  const anchorY = rel.top + g.rel.anchor * rel.h;
  let x = rel.cx + e.dx;
  let y = anchorY + e.dy;
  let s = e.s * (rel.h / view.relH);
  if (drag) {
    x = drag.x;
    y = drag.y;
    s = 1.1;
  }
  ctx.save();
  ctx.globalAlpha = e.alpha;
  if (g.phase === 'thrust' && !drag) {
    drawApproachRing(ctx, g, x, y, s);
    if (!g.hint) text(ctx, '推的时机', x, y - 118 * s, 26, BRIGHT_GOLD, font, { stroke: INK, strokeWidth: 6 });
  } else if (!g.hint && !drag && (g.phase === 'offer' || g.phase === 'windup' || g.phase === 'raise' || g.phase === 'pushed')) {
    const ext = envelopeExtent(s, envelopeLayers(g), e.rot);
    // 状态字整块停在红包上沿之上，加码放大时也让开描边
    text(ctx, g.phase === 'windup' ? '要塞过来了' : '还没到面前', x, y - ext.y - 42, 24, CREAM, font, { stroke: INK, strokeWidth: 5 });
  }
  drawEnvelope(ctx, x, y, s, envelopeLayers(g), font, e.rot);
  if (g.phase !== 'leave') {
    const tagScale = Math.max(0.8, Math.min(1.25, s)) * (g.phase === 'raise' ? 1 + 0.25 * Math.max(0, 1 - g.pt / 0.3) : 1);
    let tagX = x;
    let tagY = y + 92 * s;
    const coachTop = coachTopOf(view);
    // 金额落到教学条子后面时，改贴在红包左侧、条子上方
    if (tagY + 28 * tagScale > coachTop) {
      tagX = Math.max(view.box.left + 72, x - 118 * s);
      tagY = coachTop - 34;
    }
    drawAmountTag(ctx, tagX, tagY, LADDER[g.idx], font, tagScale);
  }
  ctx.restore();
}

// 金圈从外往里收，收到红包大小的那一刻就是漂亮推的正中
function drawApproachRing(ctx, g, x, y, s) {
  const center = g.pdur / 2;
  const base = 104 * s;
  const k = (g.pt - center) / center;
  const r = base * (1 - k * (k < 0 ? 1.4 : 0.35));
  const perfect = Math.abs(g.pt - center) <= g.f.perfect / 2;
  ctx.save();
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = BRIGHT_GOLD;
  ctx.beginPath();
  ctx.arc(x, y, base, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.lineWidth = perfect ? 14 : 7;
  ctx.strokeStyle = perfect ? BRIGHT_GOLD : GOLD;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(20, r), 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawHearts(ctx, g, view, rel, font) {
  if (g.phase === 'leave' || g.phase === 'gone' || g.phase === 'settle') return;
  const y = Math.max(view.box.top + 112, rel.top - 30, view.heartsMin || 0);
  if (!isFinite(g.maxHearts)) {
    // 和亲戚的气泡在同一高度，气泡在时让开
    if (!g.bubble) text(ctx, '长辈耐心用不完，红包推不掉', view.cx, y + 14, 26, CREAM, font, { stroke: INK, strokeWidth: 6 });
    return;
  }
  const s = 34;
  const gap = 42;
  const x0 = view.cx - (g.maxHearts - 1) * gap / 2;
  text(ctx, '耐心', x0 - 28, y + 16, 22, CREAM, font, { align: 'right', stroke: INK, strokeWidth: 5 });
  for (let i = 0; i < g.maxHearts; i++) {
    const alive = i < g.hearts;
    const wob = alive && g.hearts === 1 ? Math.sin(g.modeT * 14) * 2 : 0;
    heart(ctx, x0 + i * gap + wob, y, s);
    ctx.fillStyle = alive ? '#E8323C' : 'rgba(60,40,30,0.55)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
}

// ---------------- 妈妈 ----------------
function momAwayPhase(g) {
  if (!g || g.phase === 'phone') return false;
  // 转开、看回来仍用正面立绘；侧身塞红包只出现在没看的那段
  return g.mom.phase === 'chat';
}

function momShowsAway(g) {
  return momAwayPhase(g) && !!image('mom-away');
}

function drawMom(ctx, g, view, final) {
  const m = g.mom;
  let name = 'mom-watch';
  let rot = 0;
  view.momAwayPending = false;
  if (final) name = final.keepRate >= 1 ? 'mom-like' : 'mom-collect';
  else if (g.mode === 'select') name = 'mom-collect';
  else if (g.phase === 'phone') name = 'mom-chat';
  else if (momShowsAway(g)) {
    // 没看的宽立绘等亲戚画完再画，小孩不会被亲戚挡住
    view.momAwayPending = true;
  } else if (momAwayPhase(g)) name = 'mom-chat';
  else if (m.phase === 'turnAway') rot = 0.28 * (m.t / 0.4);
  if (m.phase === 'turnBack') rot = -0.22 * (1 - m.t / 0.4);
  if (view.momAwayPending) return;
  const img = image(name);
  if (!img) return;
  const glare = fx.glare > 0 ? 1 + 0.12 * Math.sin(fx.glare / 0.6 * Math.PI) : 1;
  const flash = !final && m.flash > 0 ? m.flash / 0.85 : 0;
  const h = view.momH * glare * (1 + 0.08 * flash);
  const cx = view.momX;
  const feet = view.momTop + view.momH;
  ctx.save();
  if (flash > 0) {
    const watching = m.phase === 'watch' || m.phase === 'turnBack';
    ctx.fillStyle = watching ? 'rgba(232,50,60,' + (0.22 * flash) + ')' : 'rgba(123,200,108,' + (0.22 * flash) + ')';
    ctx.beginPath();
    ctx.ellipse(cx, feet - h * 0.72, h * 0.28, h * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.translate(cx, feet);
  ctx.rotate(rot);
  ctx.translate(-cx, -feet);
  drawImageFit(ctx, img, cx, feet - h, h, false);
  ctx.restore();
}

// 没看时妈妈侧过身把红包塞给旁边的小孩。高度尽量和看着时一致，Feed 前景才挡不住两人的头。
// 没看时妈妈和小孩整组站在亲戚右侧，左边的兜和中间的红包让出来。
function momAwayPlace(view, img) {
  const aspect = img.width / img.height;
  const feet = view.momTop + view.momH;
  let h = view.momH;
  const right = view.visRight - 8;
  // 主红包大约在画面中线两侧，右侧空位从红包右边开始
  const envRight = view.cx + 86;
  const room = Math.max(120, right - envRight - 6);
  let w = aspect * h;
  if (w > room) {
    w = room;
    h = w / aspect;
  }
  const left = right - w;
  return {
    left: left, w: w, h: h, feet: feet, cx: left + w / 2,
    // 妈妈的头在这张图的左侧，大约 0.33 宽
    headX: left + w * 0.33,
  };
}

function drawMomAway(ctx, g, view) {
  if (!view.momAwayPending) return;
  const img = image('mom-away');
  if (!img) return;
  const flash = g.mom.flash > 0 ? g.mom.flash / 0.85 : 0;
  const glare = fx.glare > 0 ? 1 + 0.12 * Math.sin(fx.glare / 0.6 * Math.PI) : 1;
  const place = momAwayPlace(view, img);
  let h = place.h * glare * (1 + 0.08 * flash);
  let w = img.width / img.height * h;
  const right = place.left + place.w;
  const left = right - w;
  const cx = left + w / 2;
  const feet = place.feet;
  view.momAwayHeadX = left + w * 0.33;
  view.momAwayLeft = left;
  view.momAwayRight = right;
  ctx.save();
  if (flash > 0) {
    ctx.fillStyle = 'rgba(123,200,108,' + (0.22 * flash) + ')';
    ctx.beginPath();
    ctx.ellipse(cx, feet - h * 0.72, h * 0.28, h * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  drawImageFit(ctx, img, cx, feet - h, h, false);
  ctx.restore();
}

function drawMomEye(ctx, x, y, open, font, flash) {
  const pulse = flash > 0 ? 1 + 0.08 * Math.sin((1 - flash) * Math.PI) : 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = open ? 'rgba(140,28,24,0.92)' : 'rgba(28,78,36,0.92)';
  rr(ctx, -86, -30, 172, 60, 28);
  ctx.fill();
  ctx.save();
  ctx.translate(-36, 0);
  if (open) {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-18, -2);
    ctx.quadraticCurveTo(0, 10, 18, -2);
    ctx.stroke();
  }
  ctx.restore();
  text(ctx, open ? '妈在看' : '妈没看', 22, 1, 26, open ? '#FFD2C8' : '#C8F0B4', font);
  ctx.restore();
}

// ---------------- 你的手和兜 ----------------
// 第一人称的袖子和外套要一直延伸到屏幕边：贴图贴着可见区边缘放，
// 动画把它拉离边缘时，用最外一条像素拉伸补上（只补袖子那一截）
function drawForeground(ctx, img, x, y, w, h, view, side, from) {
  ctx.drawImage(img, x, y, w, h);
  const strip = 3;
  const bottom = view.visBottom;
  if (bottom > y + h) {
    // 拉伸最下 15% 而不是最后一行，布纹只是被拉长，不会变成竖条
    const tail = img.height * 0.15;
    ctx.drawImage(img, 0, img.height - tail, img.width, tail, x, y + h * 0.85, w, bottom - (y + h * 0.85));
  }
  const sy = img.height * from;
  if (side === 'left' && view.visLeft < x) {
    ctx.drawImage(img, 0, sy, strip, img.height - sy, view.visLeft, y + h * from, x - view.visLeft + 1, h * (1 - from));
  } else if (side === 'right' && view.visRight > x + w) {
    ctx.drawImage(img, img.width - strip, sy, strip, img.height - sy, x + w - 1, y + h * from, view.visRight - (x + w) + 1, h * (1 - from));
  }
}

function drawPocket(ctx, g, view, held, font) {
  const open = held || fx.pocketGlow > 0 || (g.mode === 'play' && (g.phase === 'settle'));
  const img = image(open ? 'pocket-open' : 'pocket-closed');
  const p = view.pocket;
  const h = 760;
  // 兜口在原图约 (0.46, 0.65)；贴图左边贴着屏幕左边
  if (img) {
    const w = img.width / img.height * h;
    drawForeground(ctx, img, view.visLeft, p.y + p.h * 0.45 - h * 0.65, w, h, view, 'left', 0.55);
  }
  if (g.mode === 'play' && (g.phase === 'giveup' || view.pocketCue)) {
    const k = 0.5 + 0.5 * Math.sin(g.modeT * 12);
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.35 * k;
    ctx.strokeStyle = BRIGHT_GOLD;
    ctx.lineWidth = 8;
    rr(ctx, p.x + 6, p.y + 6, p.w - 12, p.h - 12, 26);
    ctx.stroke();
    ctx.restore();
  }
  if (g.mode === 'play' && g.phase !== 'settle' && g.phase !== 'gone') {
    const cue = held ? '兜已撑开' : view.pocketCue ? (view.detail ? '拖进来' : '点这里收') : (view.detail ? '兜 · 可拖可点' : '兜 · 点这里收');
    text(ctx, cue, p.x + p.w * 0.5, p.y + p.h - 36, 24, view.pocketCue ? BRIGHT_GOLD : CREAM, font, { stroke: INK, strokeWidth: 5 });
  }
}

function drawHand(ctx, g, view, pushT) {
  const img = image('hand-push');
  if (!img) return;
  const h = 640;
  const w = img.width / img.height * h;
  // 手掌在原图约 (0.4, 0.41)；静止时贴图右边贴着屏幕右边
  const restX = view.visRight - w * 0.6;
  const k = pushT > 0 ? Math.sin(Math.min(1, pushT / 0.22) * Math.PI) : 0;
  const tx = restX + (view.cx + 30 - restX) * k;
  const ty = view.hand.y + (view.handsY - 10 - view.hand.y) * k;
  const s = 1 + 0.12 * k;
  const wiggle = g.phase === 'thrust' && g.firstGame && !g.taught.twice ? Math.sin(g.modeT * 30) * 6 : 0;
  const x = tx - w * 0.4 * s + wiggle;
  const y = ty - h * 0.41 * s;
  if (x + w * s >= view.visRight) {
    drawForeground(ctx, img, x, y, w * s, h * s, view, 'right', 0.6);
    return;
  }
  // 推出去时贴图右边离开屏幕边：手掌那半不变形，小臂和袖子那半横向拉长接到屏幕边，
  // 不用边缘像素硬拉（会拉出一块方形色块）
  const split = 0.55;
  const srcW = img.width * split;
  const leftW = w * s * split;
  const tail = img.height * 0.15;
  const parts = [[0, srcW, x, leftW], [srcW, img.width - srcW, x + leftW, view.visRight - (x + leftW) + 1]];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    ctx.drawImage(img, p[0], 0, p[1], img.height, p[2], y, p[3], h * s);
    if (view.visBottom > y + h * s) {
      ctx.drawImage(img, p[0], img.height - tail, p[1], tail, p[2], y + h * s * 0.85, p[3], view.visBottom - (y + h * s * 0.85));
    }
  }
}

// ---------------- HUD ----------------
function drawHud(ctx, g, view, font, display) {
  const b = view.box;
  const y = b.top + 40;
  for (let i = 0; i < 3; i++) {
    const done = i < g.results.length;
    const cur = i === g.round;
    const x = b.left + 30 + i * 40;
    ctx.fillStyle = INK;
    rr(ctx, x - 16, y - 21, 32, 42, 6);
    ctx.fill();
    ctx.fillStyle = done ? (g.results[i].yuan > 0 ? RED : '#6B5B50') : cur ? '#E0565F' : '#A89888';
    rr(ctx, x - 13, y - 18, 26, 36, 5);
    ctx.fill();
    if (done && g.results[i].yuan > 0) {
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.arc(x, y - 2, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (g.mode === 'play') {
    const tt = g.time;
    text(ctx, tt.toFixed(1) + '″', view.cx, y + 2, 44, tt >= 10 ? '#FF6B5B' : CREAM, display, { stroke: INK, strokeWidth: 8 });
    drawMomEye(ctx, b.right - 92, y, g.mom.phase === 'watch' || g.mom.phase === 'turnAway', font, g.mom.flash || 0);
    const by = y + 56;
    const bw = Math.min(220, view.bw * 0.5);
    const bx = view.cx - bw / 2 + 20;
    text(ctx, '礼数', bx - 14, by, 24, CREAM, font, { align: 'right', stroke: INK, strokeWidth: 5 });
    ctx.fillStyle = INK;
    rr(ctx, bx - 3, by - 13, bw + 6, 26, 13);
    ctx.fill();
    ctx.fillStyle = g.manners >= 70 ? '#7BC86C' : g.manners >= 40 ? GOLD : '#E0565F';
    rr(ctx, bx, by - 10, Math.max(20, bw * g.manners / 100), 20, 10);
    ctx.fill();
    text(ctx, String(g.manners), bx + bw + 12, by + 1, 24, CREAM, font, { align: 'left', stroke: INK, strokeWidth: 5 });
  }
}

// ---------------- 选人 ----------------
function drawPlaque(ctx, rel, cx, y, font, display) {
  const f = FACTIONS[rel.faction];
  const w = 132;
  const h = 100;
  ctx.fillStyle = INK;
  rr(ctx, cx - w / 2 - 4, y - 4, w + 8, h + 8, 16);
  ctx.fill();
  ctx.fillStyle = '#9A5B2E';
  rr(ctx, cx - w / 2, y, w, h, 13);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  rr(ctx, cx - w / 2 + 6, y + 6, w - 12, h - 12, 9);
  ctx.stroke();
  text(ctx, rel.name, cx, y + 32, 36, CREAM, display);
  const thick = f.start >= 3 ? 3 : f.start >= 2 ? 2 : 1;
  for (let i = 0; i < thick; i++) {
    ctx.fillStyle = INK;
    ctx.fillRect(cx - 52 + i * 9 - 2, y + 58 - i * 3 - 2, 20, 26);
    ctx.fillStyle = RED;
    ctx.fillRect(cx - 52 + i * 9, y + 58 - i * 3, 16, 22);
  }
  if (isFinite(f.hearts)) {
    heart(ctx, cx + 8, y + 60, 22);
    ctx.fillStyle = '#E8323C';
    ctx.fill();
    text(ctx, '耐心' + f.hearts, cx + 36, y + 72, 20, CREAM, font);
  } else {
    text(ctx, '推不掉', cx + 26, y + 72, 22, BRIGHT_GOLD, font);
  }
}

function drawSelect(ctx, g, view, font, display) {
  const slots = candidateSlots(view, g.candidates.length);
  const t = g.modeT;
  const title = g.round === 2 ? '长辈来了' : '挑一位去拜年';
  text(ctx, '第 ' + (g.round + 1) + ' 轮', view.cx, view.box.top + 96, 30, CREAM, font, { stroke: INK, strokeWidth: 6 });
  text(ctx, title, view.cx, view.box.top + 150, 56, BRIGHT_GOLD, display, { stroke: INK, strokeWidth: 10 });
  const order = slots.map(function (s, i) { return i; });
  if (order.length === 3) order.sort(function (a, b) { return (a === 1 ? 0 : 1) - (b === 1 ? 0 : 1); });
  order.forEach(function (i) {
    const s = slots[i];
    const rel = REL_BY_KEY[g.candidates[i]];
    const img = image('rel-' + rel.key);
    const enter = ease(Math.min(1, (t - i * 0.08) / 0.5));
    let h = Math.min(520, view.bh * 0.5) * (order.length === 3 && i === 1 ? 0.94 : 1) * (g.round === 2 ? 1.12 : 1);
    // 安全区矮（Feed）时脚会悬在墙上：一半往下挪、一半放大，让脚落到地板线以下，牌子压在小腿前
    const feet = s.y + s.h - 112;
    const gap = Math.max(0, view.floorY + 24 - feet);
    h += gap * 0.5;
    const bob = Math.sin(t * 3 + i * 1.7) * 6;
    const top = feet + gap - h + bob + (1 - enter) * 60;
    ctx.save();
    ctx.globalAlpha = enter;
    if (img) drawImageFit(ctx, img, s.cx, top, h, false);
    drawEnvelope(ctx, s.cx, top + h * rel.anchor, 0.55 + 0.08 * Math.max(0, FACTIONS[rel.faction].start - 1), 1, font, Math.sin(t * 4 + i) * 0.08);
    ctx.restore();
  });
  // 牌子是点击目标，最后画，不能被前排亲戚挡住
  order.forEach(function (i) {
    const s = slots[i];
    ctx.save();
    ctx.globalAlpha = ease(Math.min(1, (t - i * 0.08) / 0.5));
    drawPlaque(ctx, REL_BY_KEY[g.candidates[i]], s.cx, s.y + s.h - 104, font, display);
    ctx.restore();
  });
}

// 选人时妈妈在你身后左下角，伸手把你往前推
function drawSelectMom(ctx, g, view, font) {
  const img = image('mom-collect');
  if (!img) return;
  const h = 560;
  const rise = ease(Math.min(1, g.modeT / 0.5));
  const top = view.box.bottom + 40 - rise * 60;
  const cx = view.box.left + 20;
  drawImageFit(ctx, img, cx, top, h, true);
  if (g.momBubble) {
    // Feed 右下是「进详情玩」，气泡右缘让开按钮
    const maxX = view.entry ? view.entry.x - 10 : view.box.right;
    bubble(ctx, g.momBubble.text, cx + 140, top + 4, Math.min(260, maxX - view.box.left), font, {
      size: 28, minX: view.box.left, maxX: maxX, tailX: cx + 70,
    });
  }
}

// ---------------- 轮间横幅和结算 ----------------
function drawBanner(ctx, g, view, font, display) {
  const r = g.results[g.results.length - 1];
  if (!r) return;
  const t = Math.min(1, g.modeT / 0.25);
  const y = view.box.top + view.bh * 0.44;
  const h = r.impact ? 268 : 200;
  ctx.save();
  ctx.globalAlpha = t;
  ctx.fillStyle = INK;
  ctx.fillRect(-400, y - h / 2 - 5, view.box.right + 800, h + 10);
  ctx.fillStyle = r.yuan > 0 ? RED : '#5B4A40';
  ctx.fillRect(-400, y - h / 2, view.box.right + 800, h);
  text(ctx, r.label, view.cx, y - h / 2 + 40, 48, BRIGHT_GOLD, display, { stroke: INK, strokeWidth: 8 });
  const line = r.yuan > 0
    ? '本轮用时 ' + r.time.toFixed(1) + ' 秒，收到 ' + r.yuan + ' 元红包'
    : '本轮用时 ' + r.time.toFixed(1) + ' 秒，红包被收回去了';
  ctx.font = '24px ' + font;
  const lines = wrap(ctx, line, view.bw + 24);
  lines.forEach(function (l, i) { text(ctx, l, view.cx, y - h / 2 + 92 + i * 34, 24, CREAM, font); });
  const factY = y - h / 2 + 92 + lines.length * 34 + 8;
  if (r.yuan > 0) {
    text(ctx, '推了 ' + r.pushes + ' 次 · 收下时' + (r.watched ? '妈在看' : '妈没看'), view.cx, factY, 24, CREAM, font);
  }
  text(ctx, '礼数 ' + r.manners + (r.momCut ? '（被看见扣了 ' + r.momCut + '）' : '') + ' · 得分 ' + r.score, view.cx, factY + (r.yuan > 0 ? 34 : 0), 24, GOLD, font);
  if (r.impact) {
    ctx.font = '22px ' + font;
    const impactLines = wrap(ctx, r.impact, view.bw + 16);
    impactLines.forEach(function (l, i) {
      text(ctx, l, view.cx, factY + 70 + i * 30, 22, r.momCut ? '#FFD2C8' : '#C8F0B4', font);
    });
  }
  ctx.restore();
}

function drawResult(ctx, g, view, app, font, display) {
  const f = g.final;
  if (!f) return;
  const b = view.box;
  const t = g.modeT;
  ctx.fillStyle = 'rgba(40,16,10,0.55)';
  ctx.fillRect(-400, -400, app.W + 800, app.H + 800);

  const cardTop = b.top + 6;
  ctx.font = '18px ' + font;
  const tipLines = wrap(ctx, f.tip || '', view.bw - 28).slice(0, 2);
  const cardH = 404 + Math.max(0, tipLines.length - 1) * 22;
  const k = backOut(Math.min(1, t / 0.45));
  ctx.save();
  ctx.translate(view.cx, cardTop + cardH / 2);
  ctx.scale(k, k);
  ctx.translate(-view.cx, -(cardTop + cardH / 2));
  ctx.fillStyle = INK;
  rr(ctx, b.left - 4, cardTop - 4, view.bw + 8, cardH + 8, 24);
  ctx.fill();
  ctx.fillStyle = CREAM;
  rr(ctx, b.left, cardTop, view.bw, cardH, 20);
  ctx.fill();
  const stampS = t < 0.5 ? 1 : 1 + 0.6 * Math.max(0, 1 - (t - 0.5) / 0.2);
  ctx.save();
  ctx.translate(view.cx, cardTop + 46);
  ctx.rotate(-0.05);
  ctx.scale(stampS, stampS);
  ctx.strokeStyle = RED;
  ctx.lineWidth = 5;
  ctx.font = '44px ' + display;
  const sw = ctx.measureText(f.tier.title).width + 36;
  rr(ctx, -sw / 2, -32, sw, 64, 12);
  ctx.stroke();
  text(ctx, f.tier.title, 0, 2, 44, RED, display);
  ctx.restore();
  text(ctx, '三轮共收到 ' + f.received + ' 元红包', view.cx, cardTop + 100, 26, INK, font, { weight: 'bold' });
  g.results.forEach(function (r, i) {
    const y = cardTop + 132 + i * 54;
    const rel = REL_BY_KEY[r.rel];
    text(ctx, rel.name, b.left + 16, y, 24, INK, display, { align: 'left' });
    text(ctx, r.yuan > 0 ? r.yuan + ' 元 · ' + r.label : '没收到 · ' + r.label, b.left + 84, y, 20, r.yuan > 0 ? RED : '#8A7A70', font, { align: 'left', weight: 'bold' });
    const watch = r.yuan > 0 ? ('收下时' + (r.watched ? '妈在看' : '妈没看')) : '没有收下';
    text(ctx, '推了 ' + r.pushes + ' 次 · ' + watch + ' · 礼数 ' + r.manners, b.left + 16, y + 24, 20, '#6B5040', font, { align: 'left' });
  });
  const keepPct = Math.round(f.keepRate * 100);
  text(ctx, '平均礼数 ' + f.manners + '，这局留下 ' + keepPct + '%', view.cx, cardTop + 300, 22, INK, font);
  text(ctx, '90 全留，70 留两成，40 留一成', view.cx, cardTop + 326, 18, '#6B5040', font);
  text(ctx, '上交 ' + f.handed + ' 元 · 到手 ' + f.kept + ' 元', view.cx, cardTop + 354, 24, RED, font, { weight: 'bold' });
  tipLines.forEach(function (l, i) {
    text(ctx, l, view.cx, cardTop + 382 + i * 22, 18, RED, font);
  });
  ctx.restore();
  text(ctx, '背景音乐 Happy New Years · Alex McCulloch · CC0', 708, 1528, 16, 'rgba(255,241,214,0.9)', font, { align: 'right', stroke: INK, strokeWidth: 4 });

  // 第二拍：妈妈来收红包。整块落在结算板下面，气泡不压提示句。
  const m = Math.max(0, Math.min(1, (t - 1.3) / 0.5));
  if (m <= 0) return;
  const bandTop = cardTop + cardH + 16;
  const bandBottom = view.again.y - 16;
  const line = f.keepRate >= 1 ? '这回你自己留着吧' : f.keepRate <= 0 ? '没礼貌，下回不带你来了' : '妈帮你存着';
  const momBubble = measureBubble(ctx, line, view.bw - 150, 26, font);
  const bubbleBottom = bandTop + momBubble.h;
  const rowsTop = bubbleBottom + 28;
  const rowGap = Math.min(40, Math.max(32, (bandBottom - rowsTop - 36) / 2));
  const img = image(f.keepRate >= 1 ? 'mom-like' : 'mom-collect');
  const momH = Math.min(220, Math.max(120, bandBottom - bandTop));
  ctx.save();
  ctx.globalAlpha = m;
  if (img) drawImageFit(ctx, img, b.left + 36 - (1 - ease(m)) * 80, bandTop, momH, false);
  bubble(ctx, line, b.left + 250, bubbleBottom, view.bw - 150, font, { size: 26, minX: b.left + 96, maxX: b.right, tailX: b.left + 108 });
  const nx = b.left + 128;
  const rows = [['收到', f.received + ' 元', CREAM, 28], ['上交', f.handed + ' 元', '#FFB4A0', 28], ['到手', f.kept + ' 元', BRIGHT_GOLD, 36]];
  rows.forEach(function (row, i) {
    const y = rowsTop + i * rowGap + (i === 2 ? 4 : 0);
    const show = Math.max(0, Math.min(1, (t - 1.6 - i * 0.28) / 0.22));
    if (show <= 0) return;
    ctx.save();
    ctx.globalAlpha = m * show;
    text(ctx, row[0], nx, y, 24, CREAM, font, { align: 'left', stroke: INK, strokeWidth: 6 });
    text(ctx, row[1], nx + 64, y, row[3], row[2], display, { align: 'left', stroke: INK, strokeWidth: 7 });
    ctx.restore();
  });
  ctx.restore();

  if (t > 2.4) {
    const r = view.again;
    ctx.fillStyle = INK;
    rr(ctx, r.x - 4, r.y - 4, r.w + 8, r.h + 8, 26);
    ctx.fill();
    ctx.fillStyle = RED;
    rr(ctx, r.x, r.y, r.w, r.h, 22);
    ctx.fill();
    text(ctx, '再去拜年', r.x + r.w / 2, r.y + r.h / 2 + 2, 40, BRIGHT_GOLD, display);
  }
}

function momWatching(g) {
  return g.mom.phase === 'watch' || g.mom.phase === 'turnAway';
}

// 当前该推、该收，还是先等。第一轮用更直白的句子，并写上妈妈和耐心怎么影响这一下。
function coachOf(g, detail, dragging) {
  const watch = momWatching(g);
  const teach = g.round === 0 && g.firstGame;
  let main = '看着红包';
  let act = 'wait';
  const ph = g.phase;
  if (dragging) {
    main = '拖到兜口，放手就收下';
    act = 'take';
  } else if (g.pocketHeld) {
    main = watch ? '妈在看，别一边撑一边推' : '兜已撑开，塞来就进兜';
  } else if (ph === 'thrust') {
    main = detail ? '金圈合上时上滑：推回去' : '金圈合上时点红包：推回去';
    act = 'push';
  } else if (ph === 'windup') {
    main = g.fakeNext ? '先别推，看他是不是真塞' : '红包要塞到面前了，准备推';
  } else if (ph === 'fake') {
    main = '这是假动作，先别推';
  } else if (ph === 'giveup') {
    main = detail ? '他要收回去了：拖进兜，或点兜' : '他要收回去了：点下面的兜';
    act = 'take';
  } else if (ph === 'leave') {
    main = '点他的袖子，拽回来';
    act = 'grab';
  } else if (ph === 'doze') {
    main = '他睡着了，这时候别点';
  } else if (ph === 'cupEar') {
    main = '他在装听不见，这时候别推';
  } else if (ph === 'tussle') {
    main = '连点红包，把这一下推回去';
    act = 'push';
  } else if (g.pushes >= 2 && !watch && (ph === 'offer' || ph === 'raise' || ph === 'pushed' || ph === 'phone')) {
    main = detail ? '妈没看：把红包拖进兜' : '妈没看：点下面的兜收下';
    act = 'take';
  } else if (g.pushes >= 2 && g.hearts <= 1 && isFinite(g.hearts)) {
    main = detail ? '耐心快没了：拖进兜，或点兜' : '耐心快没了：点兜收下';
    act = 'take';
  } else if (ph === 'offer' || ph === 'raise' || ph === 'pushed' || ph === 'phone' || ph === 'enter') {
    main = teach ? '先等。红包到面前、金圈出现再推' : '等红包塞到面前再推';
  }
  const sub1 = !isFinite(g.hearts) ? '长辈耐心用不完，推不掉' : ('耐心剩 ' + g.hearts + ' 颗，推一次少一颗');
  let sub2;
  if (watch && g.pushes < 2) sub2 = '妈在看：没推够两下就收，礼数要扣';
  else if (!watch) sub2 = '妈没看：这时候收，不扣这份礼数';
  else sub2 = '妈在看：已推够两下，可以收';
  return { main: main, sub1: sub1, sub2: sub2, act: act };
}

// Feed 底栏的「进详情玩」会压住条子下沿，条子上移到按钮上方留出空隙。
function coachTopOf(view) {
  let top = view.pocket.y + 8;
  if (view.entry) top = Math.min(top, view.entry.y - 116);
  return top;
}

function drawCoach(ctx, g, view, font, display, dragging) {
  const coach = coachOf(g, view.detail, dragging);
  view.pocketCue = coach.act === 'take';
  const b = view.box;
  const w = Math.min(view.bw - 8, 420);
  const x = view.cx - w / 2;
  const top = coachTopOf(view);
  ctx.fillStyle = 'rgba(58,31,20,0.86)';
  rr(ctx, x, top, w, 108, 16);
  ctx.fill();
  if (g.round === 0 && g.firstGame) {
    text(ctx, '第 1 轮教学', view.cx, top + 16, 18, BRIGHT_GOLD, font);
  }
  text(ctx, coach.main, view.cx, top + (g.round === 0 && g.firstGame ? 42 : 32), 24, coach.act === 'wait' ? CREAM : BRIGHT_GOLD, display, { stroke: INK, strokeWidth: 5 });
  text(ctx, coach.sub1, view.cx, top + 68, 18, CREAM, font);
  text(ctx, coach.sub2, view.cx, top + 90, 18, CREAM, font);
}

function drawCredit(ctx, view, font) {
  text(ctx, '背景音乐 Happy New Years · Alex McCulloch · CC0', 708, 1528, 16, 'rgba(255,241,214,0.9)', font, { align: 'right', stroke: INK, strokeWidth: 4 });
}

function drawEntryButton(ctx, view, display) {
  const r = view.entry;
  if (!r) return;
  ctx.fillStyle = INK;
  rr(ctx, r.x - 4, r.y - 4, r.w + 8, r.h + 8, 22);
  ctx.fill();
  ctx.fillStyle = RED;
  rr(ctx, r.x, r.y, r.w, r.h, 18);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  rr(ctx, r.x + 6, r.y + 6, r.w - 12, r.h - 12, 13);
  ctx.stroke();
  text(ctx, '进详情玩', r.x + r.w / 2, r.y + r.h / 2 + 2, 34, BRIGHT_GOLD, display);
}

// ---------------- 总入口 ----------------
export function drawScene(ctx, app, game, ui) {
  const g = game.state;
  const box = app.box;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#5A2A1A';
  ctx.fillRect(0, 0, app.canvas.width, app.canvas.height);
  app.applyDesignTransform(ctx);
  if (!box) return;
  const view = layout(box, ui.detail, g.rel, g.mode);
  view.visBottom = app.H + app.bleed.bottom;
  view.visLeft = -app.bleed.left;
  view.visRight = app.W + app.bleed.right;
  const font = app.font;
  const display = app.display;

  const shake = fx.shake > 0 ? fx.shake * 40 : 0;
  ctx.save();
  if (shake) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  if (fx.zoom > 0) {
    const z = 1 + 0.04 * Math.sin(fx.zoom / 0.35 * Math.PI);
    ctx.translate(view.cx, view.handsY);
    ctx.scale(z, z);
    ctx.translate(-view.cx, -view.handsY);
  }
  if (g.mode === 'play') view.pocketCue = coachOf(g, view.detail, ui.drag).act === 'take';
  const elderRound = g.round === 2 && (g.mode === 'play' || g.mode === 'banner' || g.mode === 'result');
  view.floorY = drawBackground(ctx, app, elderRound ? 'bg-livingroom' : 'bg-hallway');
  // 妈妈站在地板上、你胳膊后面，腿被前景挡住；按成年人比例，不能比门框矮一大截
  view.momH = Math.min(640, view.bh * 0.6);
  view.momTop = view.floorY + 70 - view.momH;

  if (g.mode === 'select') {
    drawSelect(ctx, g, view, font, display);
    drawSelectMom(ctx, g, view, font);
  } else if (g.mode === 'play' || g.mode === 'banner') {
    drawMom(ctx, g, view, null);
    const rel = drawRelative(ctx, g, view);
    if (g.mode === 'play') {
      const env = liveEnvelope(g, view);
      view.envTop = env.top;
      view.tussleEnvTop = tussleHighestEnvelopeTop(g, view);
      const copy = layoutPlayCopy(ctx, g, view, font, display, g.phase === 'tussle' ? view.tussleEnvTop : view.envTop);
      view.copy = copy;
      view.heartsMin = (copy.mom || copy.rel) ? copy.speechBottom + 4 : 0;
      drawHearts(ctx, g, view, rel, font);
      drawPocket(ctx, g, view, g.pocketHeld, font);
      // 没看的立绘画在前景之后，Feed 里小孩不会被袖子挡住；红包仍压在最上面
      drawMomAway(ctx, g, view);
      drawPlayEnvelope(ctx, g, view, rel, font, ui.drag);
      drawHand(ctx, g, view, ui.pushT);
      drawFlyingEnvelope(ctx, g, font);
      drawStateMarks(ctx, g, view, rel, display);
      if (copy.rel) {
        bubble(ctx, g.bubble.text, copy.rel.x, copy.rel.y, copy.rel.maxW, font,
          { size: copy.rel.size, minX: copy.rel.minX, maxX: copy.rel.maxX, tailX: copy.rel.tailX, tail: copy.tail, fill: g.bubble.perfect ? BRIGHT_GOLD : CREAM });
      }
      if (copy.mom) {
        bubble(ctx, g.momBubble.text, copy.mom.x, copy.mom.y, copy.mom.maxW, font,
          { size: copy.mom.size, minX: copy.mom.minX, maxX: copy.mom.maxX, tailX: copy.mom.tailX, tail: copy.tail, fill: '#FFD9D0' });
      }
    } else {
      drawMomAway(ctx, g, view);
      drawPocket(ctx, g, view, false, font);
      drawBanner(ctx, g, view, font, display);
    }
  } else if (g.mode === 'result') {
    drawResult(ctx, g, view, app, font, display);
  }

  drawParticles(ctx, display, g.phase === 'tussle');
  ctx.restore();

  if (g.mode === 'play') drawCoach(ctx, g, view, font, display, ui.drag);
  if (g.mode !== 'result') drawHud(ctx, g, view, font, display);
  if (g.mode === 'select') drawCredit(ctx, view, font);
  if (g.hint && g.mode === 'play' && g.phase !== 'tussle') {
    const copy = view.copy || layoutPlayCopy(ctx, g, view, font, display, view.envTop);
    const hint = copy.hint;
    let k = backOut(Math.min(1, g.hint.t / 0.25));
    // 弹出放大时也不压到红包上沿
    if (view.envTop && hint.h > 0) {
      const room = view.envTop - 16 - hint.top;
      k = Math.min(k, Math.max(1, room / hint.h));
    }
    ctx.save();
    ctx.translate(hint.x, hint.y);
    ctx.scale(k, k);
    ctx.fillStyle = 'rgba(58,31,20,0.78)';
    rr(ctx, -hint.w / 2, -hint.h / 2, hint.w, hint.h, 16);
    ctx.fill();
    text(ctx, g.hint.text, 0, 2, hint.size, BRIGHT_GOLD, display, { stroke: INK, strokeWidth: 8 });
    ctx.restore();
  }
  if (fx.flash > 0) {
    ctx.fillStyle = fx.flashColor + (fx.flash * 1.6).toFixed(3) + ')';
    ctx.fillRect(-400, -400, app.W + 800, app.H + 800);
  }
  if (g.resume > 0) {
    ctx.fillStyle = 'rgba(30,12,8,0.45)';
    ctx.fillRect(-400, -400, app.W + 800, app.H + 800);
    text(ctx, '接着收', view.cx, view.box.top + view.bh * 0.45, 64, BRIGHT_GOLD, display, { stroke: INK, strokeWidth: 12 });
  }
  if (!ui.detail && g.mode !== 'result') drawEntryButton(ctx, view, display);
}

function drawFlyingEnvelope(ctx, g, font) {
  const f = fx.envFly;
  if (!f) return;
  const q = ease(f.t / 0.35);
  const x = f.from.x + (f.to.x - f.from.x) * q;
  const y = f.from.y + (f.to.y - f.from.y) * q - Math.sin(q * Math.PI) * 80;
  drawEnvelope(ctx, x, y, 1.1 - 0.6 * q, envelopeLayers(g), font, q * 0.8);
}

function drawStateMarks(ctx, g, view, rel, display) {
  const headY = rel.top + rel.h * 0.1;
  if (g.phase === 'doze') {
    for (let i = 0; i < 3; i++) {
      const k = (g.modeT * 0.8 + i / 3) % 1;
      ctx.save();
      ctx.globalAlpha = 1 - k;
      text(ctx, 'Z', view.cx + 80 + k * 60, headY - k * 90, 34 + k * 20, CREAM, display, { stroke: INK, strokeWidth: 6 });
      ctx.restore();
    }
  } else if (g.phase === 'giveup') {
    const k = (g.pt * 1.5) % 1;
    ctx.fillStyle = '#9AD0F0';
    ctx.beginPath();
    ctx.ellipse(view.cx + 70, headY + k * 40, 8, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (g.phase === 'windup' && !g.fakeNext) {
    text(ctx, '！', view.cx + 90, headY - 30, 60, '#FF5A4A', display, { stroke: INK, strokeWidth: 8 });
  } else if (g.phase === 'tussle') {
    drawTussle(ctx, g, view, display);
  }
}

function drawTussle(ctx, g, view, display) {
  const copy = view.copy;
  const speechBottom = (copy && copy.speechBottom) || (view.box.top + 114);
  const heartsBottom = Math.max(speechBottom + 4, view.heartsMin || 0) + 40;
  const envTop = view.tussleEnvTop || tussleHighestEnvelopeTop(g, view);
  const blockH = 118;
  // 整块放在红包上沿之上、耐心心形之下；按彩蛋里红包最高位置留空
  let top = envTop - 12 - blockH;
  if (top < heartsBottom + 8) top = heartsBottom + 8;
  if (top + blockH > envTop - 8) top = envTop - 8 - blockH;
  const y = top + 24;
  const pulse = 1 + 0.06 * Math.sin(g.pt * 18);
  ctx.save();
  ctx.fillStyle = 'rgba(58,31,20,0.78)';
  rr(ctx, view.cx - 132, y - 24, 264, 48, 14);
  ctx.fill();
  text(ctx, '推推搡搡！', view.cx, y, 40 * pulse, BRIGHT_GOLD, display, { stroke: INK, strokeWidth: 8 });
  ctx.restore();
  const goal = g.tussleGoal;
  const w = Math.min(320, view.bw - 80);
  const x = view.cx - w / 2;
  const by = y + 30;
  ctx.fillStyle = 'rgba(58,31,20,0.8)';
  rr(ctx, x - 6, by - 6, w + 12, 28, 14);
  ctx.fill();
  ctx.fillStyle = g.tussleTaps >= goal ? '#FFD35A' : '#E8323C';
  rr(ctx, x, by, w * Math.min(1, g.tussleTaps / goal), 16, 8);
  ctx.fill();
  ctx.fillStyle = CREAM;
  rr(ctx, x, by + 22, w * Math.max(0, 1 - g.pt / g.pdur), 6, 3);
  ctx.fill();
  const count = g.tussleTaps >= goal ? '推赢了！' : '连点推回去 ' + g.tussleTaps + '/' + goal;
  ctx.font = '24px ' + display;
  const countW = ctx.measureText(count).width + 28;
  ctx.fillStyle = 'rgba(58,31,20,0.78)';
  rr(ctx, view.cx - countW / 2, by + 32, countW, 30, 12);
  ctx.fill();
  text(ctx, count, view.cx, by + 47, 24, CREAM, display, { stroke: INK, strokeWidth: 6 });
}

// 首屏贴图没到之前不画任何文字，背景图一到就先铺背景
export function drawLoading(ctx, app) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#5A2A1A';
  ctx.fillRect(0, 0, app.canvas.width, app.canvas.height);
  if (!image('bg-hallway')) return;
  app.applyDesignTransform(ctx);
  drawBackground(ctx, app, 'bg-hallway');
}

