// 「这个红包我不收」的规则状态机。不碰 DOM，Feed、详情和模拟脚本共用。
// 判定只看点下那一刻的状态，不按点击次数、频率或间隔计分。

import {
  LADDER, ROUND_RULES, ROUND_TIME, HEART_DECAY, START_MANNERS,
  FACTIONS, RELATIVES, REL_BY_KEY, LINES, MOM_LINES, TIERS,
} from './data.js';

const ROUNDS = 3;
const ENTER_TIME = 0.6;
const PUSHED_TIME = 0.42;
const RAISE_TIME = 0.7;
const LEAVE_TIME = 1.0;
const PHONE_TIME = 2.0;
const DOZE_TIME = 1.5;
const CUP_EAR_TIME = 1.0;
const SNEAK_TIME = 0.6;
const FAKE_TIME = 0.55;
const SETTLE_TIME = 0.75;
const BANNER_TIME = 2.4;
const RESUME_TIME = 0.6;
// 详情页拖着红包往兜里送时，亲戚的手停在原地等你，最多等这么久
const GRIP_MAX = 1.5;
// 详情页彩蛋「推推搡搡」：第二轮起第二次推中后，2 秒内连点够数就多推出一档；一局只出一次
const TUSSLE_TIME = 2.0;
const TUSSLE_GOAL = 8;
const TUSSLE_GUARD = 0.8;
const THRUST_GRACE = 0.12;
const GRIP_PHASES = { offer: 1, windup: 1, fake: 1, thrust: 1, pushed: 1, raise: 1 };

function pick(list, rng) {
  return list[Math.floor(rng() * list.length) % list.length];
}

function between(range, rng) {
  return range[0] + (range[1] - range[0]) * rng();
}

function shuffle(list, rng) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i]; out[i] = out[j]; out[j] = tmp;
  }
  return out;
}

export function createGame(options) {
  const rng = (options && options.rng) || Math.random;
  const g = {
    mode: 'select',
    round: 0,
    results: [],
    used: [],
    candidates: [],
    modeT: 0,
    rel: null,
    f: null,
    phase: '',
    pt: 0,
    pdur: 0,
    hearts: 0,
    maxHearts: 0,
    idx: 0,
    pushes: 0,
    manners: START_MANNERS,
    time: 0,
    decayAt: HEART_DECAY,
    grabUsed: false,
    pocketHeld: false,
    gripped: false,
    gripT: 0,
    detail: false,
    tussleUsed: false,
    tussleTaps: 0,
    tussleGoal: TUSSLE_GOAL,
    tussleGuard: 0,
    mom: { phase: 'watch', t: 0, dur: 99, flash: 0 },
    bubble: null,
    momBubble: null,
    hint: null,
    pending: '',
    fakeNext: false,
    dozeAt: 0,
    phoneAt: 0,
    phoneDone: true,
    settle: null,
    resume: 0,
    slowmo: 1,
    taught: {},
    firstGame: true,
    games: 0,
    events: [],
    final: null,
  };

  function emit(type, data) {
    g.events.push(Object.assign({ type: type }, data || {}));
  }

  function say(text, dur) {
    g.bubble = { text: text, t: 0, dur: dur || 1.4 };
  }

  function momSay(text, dur) {
    g.momBubble = { text: text, t: 0, dur: dur || 1.8 };
  }

  function momReact(text) {
    g.mom.flash = 0.85;
    momSay(text, 2.1);
  }

  function hint(text, key) {
    if (!g.firstGame || g.taught[key]) return;
    g.taught[key] = true;
    g.hint = { text: text, t: 0, dur: 1.8 };
  }

  function momWatching() {
    return g.mom.phase === 'watch' || g.mom.phase === 'turnAway';
  }

  function setPhase(name, dur) {
    g.phase = name;
    g.pt = 0;
    g.pdur = dur;
  }

  function addManners(delta) {
    g.manners = Math.max(0, Math.min(100, g.manners + delta));
    emit('manners', { delta: delta });
  }

  function maxIdx() {
    return ROUND_RULES[g.round].max;
  }

  function amount() {
    return LADDER[g.idx];
  }

  // ---------------- 选人 ----------------
  function drawCandidates() {
    const pool = RELATIVES.filter(function (r) { return !r.elder && g.used.indexOf(r.key) < 0; });
    if (g.round === 2) {
      const dad = shuffle(RELATIVES.filter(function (r) { return r.elder && r.side === 'father'; }), rng)[0];
      const mom = shuffle(RELATIVES.filter(function (r) { return r.elder && r.side === 'mother'; }), rng)[0];
      return rng() < 0.5 ? [dad.key, mom.key] : [mom.key, dad.key];
    }
    if (g.round === 0 && g.games === 0) {
      const rest = pool.filter(function (r) { return r.key !== 'gugu' && r.key !== 'dayi'; });
      return ['gugu', pick(rest, rng).key, 'dayi'];
    }
    for (let tries = 0; tries < 60; tries++) {
      const picked = shuffle(pool, rng).slice(0, 3);
      const sides = picked.map(function (r) { return r.side; });
      const ok = sides.indexOf('father') >= 0 && sides.indexOf('mother') >= 0 &&
        (g.round !== 0 || picked.some(function (r) { return r.faction === 'keqi'; }));
      if (ok) return picked.map(function (r) { return r.key; });
    }
    return shuffle(pool, rng).slice(0, 3).map(function (r) { return r.key; });
  }

  function enterSelect() {
    g.mode = 'select';
    g.modeT = 0;
    g.candidates = drawCandidates();
    g.rel = null;
    g.bubble = null;
    g.momBubble = g.round === 0 ? { text: MOM_LINES.hurry, t: 0, dur: 2.2 } : null;
    g.pocketHeld = false;
    g.gripped = false;
    g.tussleGuard = 0;
  }

  function choose(i) {
    if (g.mode !== 'select' || g.modeT < 0.25) return false;
    const key = g.candidates[i];
    if (!key) return false;
    g.rel = REL_BY_KEY[key];
    g.tussleGuard = 0;
    const base = FACTIONS[g.rel.faction];
    const rule = ROUND_RULES[g.round];
    g.f = Object.assign({}, base, { window: base.window * rule.window, perfect: base.perfect * rule.window });
    g.mode = 'play';
    g.modeT = 0;
    g.hearts = g.f.hearts;
    g.maxHearts = g.f.hearts;
    g.idx = rule.start;
    g.pushes = 0;
    g.manners = START_MANNERS;
    g.time = 0;
    g.decayAt = HEART_DECAY;
    g.grabUsed = false;
    g.pending = '';
    g.fakeNext = false;
    g.settle = null;
    g.bubble = null;
    g.momBubble = null;
    g.momCut = 0;
    g.takeImpact = '';
    g.dozeAt = g.f.doze ? 2.5 + rng() * 3 : 0;
    g.phoneDone = g.f.elder || rng() > 0.35;
    g.phoneAt = 4 + rng() * 5;
    g.mom = { phase: 'watch', t: 0, dur: between(rule.watch, rng), flash: 0 };
    momReact(MOM_LINES.watch);
    setPhase('enter', ENTER_TIME);
    emit('sfx', { name: 'gong' });
    return true;
  }

  // ---------------- 亲戚节奏 ----------------
  function nextOffer(short) {
    if (g.hearts <= 0) return startGiveup();
    const dur = short ? 0.3 : between(g.f.offer, rng);
    setPhase('offer', dur);
    if (!short && rng() < 0.7) {
      say(pick(LINES.offer[g.rel.faction], rng).replace('{name}', g.rel.name), Math.min(1.6, dur + 0.3));
    }
  }

  function afterOffer() {
    if (g.f.doze && g.dozeAt > 0 && g.time >= g.dozeAt) {
      g.dozeAt = 0;
      setPhase('doze', DOZE_TIME);
      say(LINES.doze, DOZE_TIME);
      emit('sfx', { name: 'tell' });
      return;
    }
    if (g.f.cupEar && rng() < g.f.cupEar) {
      setPhase('cupEar', CUP_EAR_TIME);
      say(LINES.cupEar, CUP_EAR_TIME);
      return;
    }
    g.fakeNext = !!g.f.fakeThrust && rng() < g.f.fakeThrust;
    setPhase('windup', between(g.f.windup, rng));
    if (g.fakeNext) say(LINES.fake, 0.9);
    emit('sfx', { name: 'tell' });
  }

  function startThrust() {
    setPhase('thrust', g.f.window + THRUST_GRACE);
    if (g.firstGame && !g.taught.push) {
      g.slowmo = 0.5;
      hint('推！', 'push');
    }
  }

  function startGiveup() {
    setPhase('giveup', g.f.giveup);
    say(g.rel.faction === 'haoshuang' ? LINES.giveupHaoshuang : pick(LINES.giveup, rng), g.f.giveup + 0.4);
    emit('sfx', { name: 'heart' });
    hint('快收！', 'giveup');
  }

  function startLeave(line) {
    setPhase('leave', LEAVE_TIME);
    if (line) say(line, 1.2);
    emit('sfx', { name: 'fail' });
    if (!g.grabUsed) hint('拽袖子！', 'grab');
  }

  function loseHeart() {
    if (!isFinite(g.hearts)) return;
    g.hearts = Math.max(0, g.hearts - 1);
    emit('heart', { left: g.hearts });
  }

  // ---------------- 结束一轮 ----------------
  function finish(outcome, yuan, label) {
    g.slowmo = 1;
    g.pocketHeld = false;
    g.gripped = false;
    const score = Math.round(yuan * (0.5 + g.manners / 100));
    if (outcome === 'lost') { g.momCut = 0; g.takeImpact = ''; }
    g.settle = {
      outcome: outcome, yuan: yuan, label: label, score: score,
      manners: g.manners, time: g.time, rel: g.rel.key,
      pushes: g.pushes, watched: momWatching(), momCut: g.momCut || 0,
      impact: g.takeImpact || '',
    };
    setPhase(outcome === 'lost' ? 'gone' : 'settle', SETTLE_TIME);
    if (yuan > 0) {
      emit('sfx', { name: 'take' });
      emit('fx', { kind: 'pocket', yuan: yuan });
      emit('vibrate');
    }
  }

  function takeNow(source) {
    let yuan = amount();
    let label = '收下了';
    if (source === 'giveup') {
      yuan = Math.round(yuan * 1.1);
      label = '见好就收';
      addManners(10);
    } else if (source === 'thrust') {
      label = '顺势收下';
      addManners(5);
    }
    g.momCut = 0;
    if (momWatching() && g.pushes < 2) {
      addManners(-30);
      g.momCut = 30;
      g.takeImpact = MOM_LINES.seenCut;
      momReact(MOM_LINES.glare);
      emit('fx', { kind: 'glare' });
    } else {
      if (g.pushes >= 2) addManners(10);
      if (momWatching()) {
        g.takeImpact = MOM_LINES.seenOk;
        momSay(MOM_LINES.seenOk, 2.0);
      } else {
        g.takeImpact = MOM_LINES.unseen;
        momSay(MOM_LINES.unseen, 2.0);
      }
    }
    say(pick(LINES.take, rng), 1.2);
    finish('take', yuan, label);
  }

  function forced(label, line) {
    if (g.pocketHeld && label === '被硬塞') return takeNow('thrust');
    g.momCut = 0;
    if (g.pushes === 0 && momWatching() && label === '被硬塞') {
      addManners(-15);
      g.momCut = 15;
      g.takeImpact = MOM_LINES.seenCut;
      momReact(MOM_LINES.noPush);
      emit('fx', { kind: 'glare' });
    } else if (!momWatching()) {
      g.takeImpact = MOM_LINES.unseen;
      momSay(MOM_LINES.unseen, 2.0);
    } else {
      g.takeImpact = MOM_LINES.seenOk;
      momSay(MOM_LINES.seenOk, 2.0);
    }
    say(line || LINES.forced, 1.2);
    finish('forced', amount(), label);
  }

  function raise() {
    if (g.idx >= maxIdx()) return false;
    g.idx = Math.min(maxIdx(), g.idx + g.f.step);
    setPhase('raise', RAISE_TIME);
    say(pick(LINES.raise, rng), 1.1);
    emit('sfx', { name: 'raise' });
    emit('fx', { kind: 'raise', yuan: amount() });
    emit('vibrate');
    return true;
  }

  // ---------------- 玩家动作 ----------------
  function push() {
    if (g.mode !== 'play' || g.resume > 0) return false;
    const ph = g.phase;
    if (g.tussleGuard > 0 && ph !== 'thrust' && ph !== 'tussle') return false;
    if (ph === 'enter' || ph === 'settle' || ph === 'gone' || ph === 'sneak' || ph === 'leave') return false;
    if (ph === 'doze') return wakeEarly();
    if (ph === 'tussle') {
      g.tussleTaps++;
      emit('sfx', { name: 'push' });
      if (g.tussleTaps % 3 === 0) emit('fx', { kind: 'push' });
      if (g.tussleTaps >= TUSSLE_GOAL) endTussle();
      return true;
    }
    if (ph === 'cupEar') return missElder(LINES.misheard);
    if (ph === 'thrust') {
      const center = g.f.window / 2;
      const perfect = Math.abs(g.pt - center) <= g.f.perfect / 2;
      g.slowmo = 1;
      g.pushes++;
      if (g.pocketHeld && momWatching()) {
        addManners(-20);
        momSay(MOM_LINES.pocketOpen);
        emit('fx', { kind: 'glare' });
      }
      addManners(perfect ? 15 : 8);
      loseHeart();
      emit('sfx', { name: perfect ? 'perfect' : 'push' });
      emit('fx', { kind: perfect ? 'perfect' : 'push' });
      emit('vibrate');
      const p = g.f.raise[perfect ? 0 : 1];
      g.pending = '';
      if (g.idx < maxIdx() && rng() < p) {
        g.pending = g.f.fakeRaise && rng() < g.f.fakeRaise ? 'fakeRaise' : 'raise';
      }
      if (g.detail && g.round >= 1 && !g.tussleUsed && g.pushes === 2) {
        g.tussleUsed = true;
        g.tussleTaps = 0;
        g.pending = '';
        setPhase('tussle', TUSSLE_TIME);
        say('哎呀跟我客气啥！拿着！', TUSSLE_TIME);
        emit('tussle', { start: true });
        return true;
      }
      setPhase('pushed', PUSHED_TIME);
      say(perfect ? '推得漂亮' : pick(LINES.pushed, rng), 0.9);
      if (g.bubble) g.bubble.perfect = perfect;
      if (g.pushes === 1) hint('推两下再收', 'twice');
      return true;
    }
    // 没在塞的时候推 = 推空
    emit('sfx', { name: 'whiff' });
    emit('fx', { kind: 'whiff' });
    if (g.f.sneak) {
      setPhase('sneak', SNEAK_TIME);
      say(LINES.sneak, 1.2);
      return true;
    }
    addManners(-5);
    loseHeart();
    say(pick(LINES.whiff, rng), 0.9);
    if (g.hearts <= 0 && (ph === 'offer' || ph === 'phone' || ph === 'windup' || ph === 'fake')) startGiveup();
    return true;
  }

  function take() {
    if (g.mode !== 'play' || g.resume > 0) return false;
    const ph = g.phase;
    if (ph === 'enter' || ph === 'settle' || ph === 'gone' || ph === 'sneak' || ph === 'leave' || ph === 'tussle') return false;
    if (ph === 'doze') return wakeEarly();
    takeNow(ph === 'thrust' || ph === 'giveup' ? ph : '');
    return true;
  }

  function grab() {
    if (g.mode !== 'play' || g.phase !== 'leave' || g.grabUsed) return false;
    g.grabUsed = true;
    addManners(-40);
    g.momCut = 0;
    g.takeImpact = '最后一拽，礼数大扣，上交会变多';
    say(LINES.grab, 1.2);
    momReact(MOM_LINES.grab);
    emit('sfx', { name: 'grab' });
    emit('fx', { kind: 'grab' });
    finish('grab', amount(), '最后一拽');
    return true;
  }

  // 长辈打盹或装听不见时点错：扣一颗耐心，不给钱
  function missElder(line) {
    emit('sfx', { name: 'whiff' });
    emit('fx', { kind: 'whiff' });
    loseHeart();
    addManners(-5);
    say(line, 0.9);
    if (g.hearts <= 0) startGiveup();
    else nextOffer(false);
    return true;
  }

  function wakeEarly() {
    return missElder(LINES.wakeEarly);
  }

  // 打盹时点任何地方都会叫醒他
  function anyTap() {
    if (g.mode === 'play' && g.phase === 'doze' && g.resume <= 0) return wakeEarly();
    return false;
  }

  function setPocketHeld(on) {
    g.pocketHeld = !!on && g.mode === 'play';
  }

  function setDetail(on) {
    g.detail = !!on;
  }

  function endTussle() {
    g.tussleGuard = TUSSLE_GUARD;
    const won = g.tussleTaps >= TUSSLE_GOAL;
    emit('tussle', { won: won, taps: g.tussleTaps });
    if (!won) {
      say('推不过我吧～', 1.0);
      return nextOffer(false);
    }
    addManners(15);
    emit('fx', { kind: 'perfect', tussleWin: true });
    emit('sfx', { name: 'perfect' });
    if (!raise()) nextOffer(false);
    say('这孩子劲儿真大！再加点！', 1.3);
  }

  function setGripped(on) {
    g.gripped = !!on && g.mode === 'play';
    g.gripT = 0;
  }

  // ---------------- 结算 ----------------
  function computeFinal() {
    const received = g.results.reduce(function (s, r) { return s + r.yuan; }, 0);
    const score = g.results.reduce(function (s, r) { return s + r.score; }, 0);
    // 先取整再分档，保证界面显示的均礼数和留存档位一致
    const avg = Math.round(g.results.reduce(function (s, r) { return s + r.manners; }, 0) / g.results.length);
    const got = g.results.filter(function (r) { return r.yuan > 0; }).length;
    const keepRate = avg >= 90 ? 1 : avg >= 80 ? 0.5 : avg >= 70 ? 0.3 : avg >= 50 ? 0.1 : 0;
    const kept = Math.round(received * keepRate);
    const seenEarly = g.results.some(function (r) { return r.yuan > 0 && r.watched && r.pushes < 2; });
    let tip = '妈看着时，先推两次再收，礼数高了到手才多';
    if (seenEarly) tip = '下次妈看着时，先推两次再收';
    else if (avg < 50) tip = '妈没看的时候再收，礼数少掉，到手会多';
    else if (avg < 90) tip = '平均礼数到 90，妈就让你全留下';
    else tip = '这回礼数够了，妈让你自己留着';
    let tier = TIERS[0];
    if (received === 0) tier = TIERS[5];
    else if (avg >= 90) tier = TIERS[0];
    else if (avg >= 80) tier = TIERS[1];
    else if (avg >= 70) tier = TIERS[2];
    else if (avg >= 50) tier = TIERS[3];
    else tier = TIERS[4];
    const best = g.results.reduce(function (b, r) { return r.yuan > b.yuan ? r : b; }, g.results[0]);
    return {
      received: received, score: score, manners: Math.round(avg), keepRate: keepRate,
      kept: kept, handed: received - kept, tier: tier, got: got, best: best, tip: tip,
    };
  }

  function restart() {
    g.round = 0;
    g.results = [];
    g.used = [];
    g.final = null;
    g.games++;
    g.firstGame = false;
    g.tussleUsed = false;
    g.tussleGuard = 0;
    enterSelect();
    emit('restart');
  }

  // ---------------- 时间推进 ----------------
  function tickMom(dt) {
    const m = g.mom;
    m.t += dt;
    if (m.t < m.dur) return;
    const turnedBefore = momWatching();
    m.t = 0;
    if (m.phase === 'watch') { m.phase = 'turnAway'; m.dur = 0.7; momReact(MOM_LINES.turnAway); }
    else if (m.phase === 'turnAway') { m.phase = 'chat'; m.dur = between(ROUND_RULES[g.round].away, rng); momReact(MOM_LINES.away); }
    else if (m.phase === 'chat') { m.phase = 'turnBack'; m.dur = 0.7; momReact(MOM_LINES.lookBack); }
    else { m.phase = 'watch'; m.dur = between(ROUND_RULES[g.round].watch, rng); momReact(MOM_LINES.watch); }
    if (m.phase === 'turnAway' || m.phase === 'turnBack') emit('sfx', { name: 'tell' });
    if (turnedBefore && !momWatching()) hint('妈没看！', 'momAway');
  }

  function tickPlay(dt) {
    if (g.tussleGuard > 0) g.tussleGuard = Math.max(0, g.tussleGuard - dt);
    g.pt += dt;
    const ph = g.phase;
    if (ph === 'enter') {
      if (g.pt >= g.pdur) nextOffer(false);
      return;
    }
    if (ph === 'settle' || ph === 'gone') {
      if (g.pt >= g.pdur) endRound();
      return;
    }
    if (ph !== 'leave' && ph !== 'sneak' && ph !== 'tussle') {
      g.time += dt;
      tickMom(dt);
      if (g.time >= ROUND_TIME) {
        // 到点亲戚收手离开，长辈也不再白送
        return startLeave(LINES.timeout);
      }
      if (isFinite(g.hearts) && g.time >= g.decayAt) {
        g.decayAt += HEART_DECAY;
        if (g.hearts > 0) {
          loseHeart();
          if (ph !== 'thrust' && ph !== 'giveup') say(LINES.decay, 1.2);
          if (g.hearts <= 0 && (ph === 'offer' || ph === 'phone' || ph === 'windup')) return startGiveup();
        }
      }
      if (!g.phoneDone && ph === 'offer' && g.time >= g.phoneAt) {
        g.phoneDone = true;
        setPhase('phone', PHONE_TIME);
        say(LINES.phone, PHONE_TIME);
        emit('sfx', { name: 'phone' });
        g.mom.phase = 'chat';
        g.mom.t = 0;
        g.mom.dur = PHONE_TIME;
        momReact(MOM_LINES.phone);
        return;
      }
    }
    if (g.pt < g.pdur) return;
    if (g.gripped && g.gripT < GRIP_MAX && GRIP_PHASES[ph]) {
      g.gripT += dt;
      return;
    }
    switch (ph) {
      case 'offer': return afterOffer();
      case 'phone': return nextOffer(false);
      case 'windup':
        if (g.fakeNext) { setPhase('fake', FAKE_TIME); return; }
        return startThrust();
      case 'fake':
        addManners(10);
        return nextOffer(false);
      case 'thrust': return forced('被硬塞');
      case 'pushed':
        if (g.pending === 'raise' && raise()) { g.pending = ''; return; }
        if (g.pending === 'fakeRaise') { g.pending = ''; setPhase('raise', RAISE_TIME); say(LINES.fakeRaise, 1.3); return; }
        return nextOffer(g.f.double && rng() < g.f.double);
      case 'raise': return nextOffer(false);
      case 'giveup': return startLeave('');
      case 'leave': return finish('lost', 0, '被收回去了');
      case 'sneak': return forced('被偷塞', LINES.sneak);
      case 'cupEar':
        addManners(10);
        return nextOffer(false);
      case 'tussle': return endTussle();
      case 'doze':
        addManners(10);
        say(LINES.wake, 1.4);
        if (!raise()) nextOffer(false);
        return;
    }
  }

  function endRound() {
    g.results.push(g.settle);
    g.used.push(g.rel.key);
    emit('roundEnd', { result: g.settle });
    g.mode = 'banner';
    g.modeT = 0;
    if (g.settle.yuan > 0) emit('sfx', { name: 'firecracker' });
  }

  function tick(dt) {
    if (g.resume > 0) {
      g.resume = Math.max(0, g.resume - dt);
      return;
    }
    const scaled = dt * g.slowmo;
    g.modeT += dt;
    if (g.bubble) { g.bubble.t += dt; if (g.bubble.t > g.bubble.dur) g.bubble = null; }
    if (g.mom.flash > 0) g.mom.flash = Math.max(0, g.mom.flash - dt);
    if (g.momBubble) { g.momBubble.t += dt; if (g.momBubble.t > g.momBubble.dur) g.momBubble = null; }
    if (g.hint) { g.hint.t += dt; if (g.hint.t > g.hint.dur) g.hint = null; }
    if (g.mode === 'play') tickPlay(scaled);
    else if (g.mode === 'banner' && g.modeT >= BANNER_TIME) {
      if (g.round < ROUNDS - 1) {
        g.round++;
        enterSelect();
      } else {
        g.mode = 'result';
        g.modeT = 0;
        g.final = computeFinal();
        emit('final', { final: g.final });
        emit('sfx', { name: 'cheer' });
      }
    }
  }

  function pauseForSwitch() {
    if (g.mode === 'play' && g.phase !== 'enter') g.resume = RESUME_TIME;
  }

  function drain() {
    return g.events.splice(0, g.events.length);
  }

  enterSelect();

  return {
    state: g,
    drain: drain,
    tick: tick,
    choose: choose,
    push: push,
    take: take,
    grab: grab,
    anyTap: anyTap,
    setPocketHeld: setPocketHeld,
    setGripped: setGripped,
    setDetail: setDetail,
    restart: restart,
    pauseForSwitch: pauseForSwitch,
    momWatching: momWatching,
    amount: amount,
  };
}
