// 用几种机器人打很多局，检查数值：全收、狂点、不动都不该比会玩的人好。
// 用法：node tools/song-hong-bao/sim.mjs [局数]

import { createGame } from '../../song-hong-bao/game.js';

const GAMES = Number(process.argv[2] || 2000);
const DT = 1 / 60;

function gauss(rng) {
  return Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
}

function seeded(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 每个机器人每帧决定做什么。aim 是这次塞出打算在第几秒推。
const BOTS = {
  全收: function (game, g) {
    if (g.phase === 'offer') game.take();
  },
  狂点: function (game, g, mem) {
    mem.cd = (mem.cd || 0) - DT;
    if (mem.cd <= 0) { mem.cd = 0.15; game.push(); }
  },
  不动: function () {},
  新手: makeSkilled(0.13, 0.32),
  会玩: makeSkilled(0.06, 0.18),
};

function makeSkilled(noise, react) {
  return function (game, g, mem, rng) {
    const watching = game.momWatching();
    if (g.phase === 'giveup' && g.pt > react) return game.take();
    if (g.phase === 'leave' && g.pt > react && rng() < 0.5) return game.grab();
    if (!g.f.elder) {
      const safe = g.pushes >= 2 || !watching;
      if (g.hearts <= 1 && safe && (g.phase === 'offer' || g.phase === 'raise')) return game.take();
      if (g.idx >= 4 && safe && g.phase === 'offer') return game.take();
      if (g.time > 12.5 && g.phase === 'offer') return game.take();
    } else if (g.time > 11 || g.idx >= 5) {
      if (g.phase === 'offer' || g.phase === 'raise') return game.take();
    }
    if (g.phase === 'thrust') {
      if (mem.thrustId !== g.time - g.pt) {
        mem.thrustId = g.time - g.pt;
        mem.aim = g.pdur / 2 + gauss(rng) * noise;
      }
      if (g.pt >= mem.aim) { mem.aim = Infinity; game.push(); }
    }
    if (g.phase === 'cupEar') mem.aim = Infinity;
  };
}

function play(bot, seed) {
  const rng = seeded(seed);
  const botRng = seeded(seed * 7 + 1);
  const game = createGame({ rng });
  const g = game.state;
  const mem = {};
  for (let frame = 0; frame < 60 * 200 && g.mode !== 'result'; frame++) {
    if (g.mode === 'select' && g.modeT > 0.4) game.choose(Math.floor(botRng() * g.candidates.length));
    if (g.mode === 'play') bot(game, g, mem, botRng);
    game.tick(DT);
    game.drain();
  }
  return g.final;
}

const rows = [];
for (const [name, bot] of Object.entries(BOTS)) {
  let received = 0, score = 0, kept = 0, manners = 0;
  const tiers = {};
  for (let i = 0; i < GAMES; i++) {
    const f = play(bot, i + 1);
    received += f.received; score += f.score; kept += f.kept; manners += f.manners;
    tiers[f.tier.title] = (tiers[f.tier.title] || 0) + 1;
  }
  rows.push({
    机器人: name,
    平均收到: Math.round(received / GAMES),
    平均得分: Math.round(score / GAMES),
    平均到手: Math.round(kept / GAMES),
    平均礼数: Math.round(manners / GAMES),
    称号: Object.entries(tiers).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} ${Math.round(n * 100 / GAMES)}%`).join('，'),
  });
}
console.table(rows);
