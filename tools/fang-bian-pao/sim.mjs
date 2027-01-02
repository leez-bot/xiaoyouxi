#!/usr/bin/env node
// 全量模拟验证 8 鞭炮 × 8 场景 = 64 种组合
import assert from 'node:assert/strict';
import { FIRECRACKERS, SCENES } from '../../fang-bian-pao/data.js';
import { createGame } from '../../fang-bian-pao/game.js';

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function checkNoNaN(obj, path = 'state') {
  if (typeof obj === 'number') {
    assert.ok(Number.isFinite(obj), `NaN/Infinity at ${path}: ${obj}`);
  } else if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) checkNoNaN(obj[i], `${path}[${i}]`);
  } else if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) checkNoNaN(v, `${path}.${k}`);
  }
}

const results = {};
let seed = 1001;

for (const sc of SCENES) {
  results[sc.id] = [];
  for (const fc of FIRECRACKERS) {
    const game = createGame({ sceneId: sc.id, firecrackerId: fc.id, rng: makeRng(seed++) });
    const seen = new Set([game.state.phase]);
    assert.equal(game.state.phase, 'idle');
    assert.equal(game.ignite(), true);
    seen.add(game.state.phase);

    let maxPeak = 0;
    let maxDent = 0;
    let spaceTriggered = false;
    let policeTriggered = false;

    const dt = 1 / 60;
    for (let i = 0; i < 60 * 10; i++) {
      game.step(dt);
      game.consumeEvents();
      seen.add(game.state.phase);
      if (game.state.obj.peakHeight > maxPeak) maxPeak = game.state.obj.peakHeight;
      if (game.state.obj.dent > maxDent) maxDent = game.state.obj.dent;
      if (game.state.space.active) spaceTriggered = true;
      if (game.state.police.active) policeTriggered = true;
      if (i % 30 === 0) checkNoNaN(game.state);
      if (game.state.phase === 'aftermath' && game.state.phaseTime > 0.3) break;
    }

    checkNoNaN(game.state);
    for (const ph of ['idle', 'fuse', 'boom', 'aftermath']) {
      assert.ok(seen.has(ph), `${sc.id} + ${fc.id} missed phase ${ph} (seen: ${[...seen].join(',')})`);
    }

    if (sc.id === 'downtown') {
      assert.ok(policeTriggered, `downtown + ${fc.id} did not trigger police!`);
      assert.ok(game.state.police.showNotice, `downtown + ${fc.id} did not show notice!`);
    }
    if (fc.id === 'rocket' && ['basin', 'bucket', 'manhole'].includes(sc.id)) {
      assert.ok(spaceTriggered, `${sc.id} + rocket did not trigger space mode!`);
    }

    results[sc.id].push({ fc: fc.id, power: fc.power, maxPeak, maxDent, spaceTriggered, policeTriggered });
  }
}

// 验证同一场景（basin / bucket / manhole）下，峰值高度和形变程度随威力严格递增
for (const sid of ['basin', 'bucket', 'manhole']) {
  const arr = results[sid];
  for (let i = 1; i < arr.length; i++) {
    assert.ok(
      arr[i].maxPeak > arr[i - 1].maxPeak,
      `${sid} peakHeight not strictly increasing: ${arr[i - 1].fc}(${arr[i - 1].maxPeak}) vs ${arr[i].fc}(${arr[i].maxPeak})`
    );
    assert.ok(
      arr[i].maxDent > arr[i - 1].maxDent,
      `${sid} dent not strictly increasing: ${arr[i - 1].fc}(${arr[i - 1].maxDent}) vs ${arr[i].fc}(${arr[i].maxDent})`
    );
  }
}

console.log('ALL 64 COMBINATIONS PASSED! Zero errors, zero NaN.');
console.log('\n--- Basin progression (power -> peakHeight px, dent 0..1, space) ---');
for (const r of results.basin) {
  console.log(`  ${r.fc.padEnd(10)} power=${String(r.power).padEnd(4)} peak=${String(r.maxPeak).padEnd(5)} dent=${r.maxDent.toFixed(3)} space=${r.spaceTriggered}`);
}
console.log('\n--- Downtown police check ---');
console.log('  triggered:', results.downtown.filter((r) => r.policeTriggered).length, '/ 8');
console.log('--- Rocket space check (basin/bucket/manhole) ---');
for (const sid of ['basin', 'bucket', 'manhole']) {
  const r = results[sid].find((x) => x.fc === 'rocket');
  console.log(`  ${sid}: space=${r.spaceTriggered}, peak=${r.maxPeak}, dent=${r.maxDent}`);
}
