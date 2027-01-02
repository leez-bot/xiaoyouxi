// 点鞭炮解压模拟器 — 纯状态机与物理模拟（无 Canvas / 无 DOM 依赖）
import { FIRECRACKERS, SCENES, FIRECRACKER_MAP, SCENE_MAP, getAftermathQuip } from './data.js';

const GRAVITY = 2100; // px/s^2 in design space

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createGame(options = {}) {
  const rng = typeof options.rng === 'function' ? options.rng : Math.random;

  const state = {
    sceneId: options.sceneId && SCENE_MAP[options.sceneId] ? options.sceneId : 'basin',
    firecrackerId: options.firecrackerId && FIRECRACKER_MAP[options.firecrackerId] ? options.firecrackerId : 'leiwang',
    phase: 'idle', // 'idle' | 'fuse' | 'boom' | 'aftermath'
    phaseTime: 0,
    totalTime: 0,
    fuseDuration: 1.2,
    fuseProgress: 0, // 0..1

    // 镜头震动与白闪
    shake: 0,
    shakeX: 0,
    shakeY: 0,
    flash: 0,

    // 主目标物体物理（相对 resting 原点：y <= 0 为向上飞）
    obj: {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: 0,
      vAngle: 0,
      scaleX: 1,
      scaleY: 1,
      peakHeight: 0,
      dent: 0, // 0..1 形变程度
      bounces: 0,
      maxBounces: 0,
      offscreenWait: 0, // 高威力飞出屏外等待时长
      inOffscreen: false,
      offscreenDone: false,
      hole: false,
      flowerSplit: 0, // 铁桶炸成铁皮花
      crater: 0,
      scorch: 0,
      charred: false,
      springBloom: false, // 火箭炸雪堆变春暖花开
      headDetached: false, // 雪人脑袋飞走
      waterEmpty: false,
      smokeTimer: 0,
    },

    // 太空演出（火箭 + 铁盆/铁桶/井盖）
    space: {
      active: false,
      progress: 0, // 0 地面 -> 0.5 平流层 -> 1.0 外太空
      altitude: 0,
      orbitAngle: 0,
      bannerAlpha: 0,
    },

    // 水缸红鲤鱼
    fish: {
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: 0,
      vAngle: 0,
      landed: false,
    },

    // 热闹市区警察彩蛋
    police: {
      active: false,
      t: 0,
      officerX: 440, // 从右侧冲入到 85
      sirenPhase: 0,
      sealed: false,
      carriedAway: false,
      carryOffset: 0,
      showNotice: false,
    },

    // 连发 / 二段爆内部计时
    stage2Pending: false,
    stage2Time: 0,
    multiRemaining: 0,
    multiTimer: 0,
    rocketPreBurn: 0,
    rocketLaunched: false,

    // 粒子与屏幕糊屏水滴/泥点
    particles: [],
    rings: [], // 冲击波环
    splatters: [], // 贴在屏幕镜头上的水花/牛粪泥点
    quip: '',
    bannerText: '',
    events: [],
  };

  function getFirecracker() {
    return FIRECRACKER_MAP[state.firecrackerId] || FIRECRACKERS[0];
  }

  function getScene() {
    return SCENE_MAP[state.sceneId] || SCENES[0];
  }

  function emit(type, payload = {}) {
    state.events.push({ type, ...payload });
  }

  function consumeEvents() {
    if (!state.events.length) return [];
    const out = state.events.slice();
    state.events.length = 0;
    return out;
  }

  function resetPhysics() {
    state.phase = 'idle';
    state.phaseTime = 0;
    state.fuseProgress = 0;
    state.shake = 0;
    state.shakeX = 0;
    state.shakeY = 0;
    state.flash = 0;

    state.obj = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: 0,
      vAngle: 0,
      scaleX: 1,
      scaleY: 1,
      peakHeight: 0,
      dent: 0,
      bounces: 0,
      maxBounces: 0,
      offscreenWait: 0,
      inOffscreen: false,
      offscreenDone: false,
      hole: false,
      flowerSplit: 0,
      crater: 0,
      scorch: 0,
      charred: false,
      springBloom: false,
      headDetached: false,
      waterEmpty: false,
      smokeTimer: 0,
    };

    state.space = { active: false, progress: 0, altitude: 0, orbitAngle: 0, bannerAlpha: 0 };
    state.fish = { active: false, x: 0, y: 0, vx: 0, vy: 0, angle: 0, vAngle: 0, landed: false };
    state.police = { active: false, t: 0, officerX: 440, sirenPhase: 0, sealed: false, carriedAway: false, carryOffset: 0, showNotice: false };

    state.stage2Pending = false;
    state.stage2Time = 0;
    state.multiRemaining = 0;
    state.multiTimer = 0;
    state.rocketPreBurn = 0;
    state.rocketLaunched = false;
    state.particles = [];
    state.rings = [];
    state.splatters = [];
    state.quip = '';
    state.bannerText = '';
    state.events.length = 0;
  }

  function selectScene(sceneId) {
    if (!SCENE_MAP[sceneId]) return false;
    state.sceneId = sceneId;
    resetPhysics();
    return true;
  }

  function selectFirecracker(firecrackerId) {
    if (!FIRECRACKER_MAP[firecrackerId]) return false;
    state.firecrackerId = firecrackerId;
    resetPhysics();
    return true;
  }

  function reset() {
    resetPhysics();
  }

  function ignite() {
    if (state.phase === 'fuse' || state.phase === 'boom') return false;
    if (state.phase === 'aftermath') resetPhysics();
    const fc = getFirecracker();
    state.phase = 'fuse';
    state.phaseTime = 0;
    state.fuseDuration = fc.fuseTime;
    state.fuseProgress = 0;
    state.rocketPreBurn = fc.isRocket ? 0.45 : 0;
    emit('fuse_start', { firecrackerId: fc.id, sceneId: state.sceneId });
    return true;
  }

  function spawnParticle(p) {
    if (state.particles.length >= 260) return;
    state.particles.push({
      x: p.x || 0,
      y: p.y || 0,
      vx: p.vx || 0,
      vy: p.vy || 0,
      g: p.g ?? 900,
      size: p.size ?? 8,
      color: p.color || '#ffd54f',
      alpha: p.alpha ?? 1,
      life: p.life ?? 1,
      maxLife: p.life ?? 1,
      rot: p.rot ?? rng() * Math.PI * 2,
      vRot: p.vRot ?? (rng() - 0.5) * 10,
      kind: p.kind || 'spark', // 'spark' | 'smoke' | 'paper' | 'leaf' | 'water' | 'mud' | 'snow' | 'flower' | 'flame' | 'debris'
      drag: p.drag ?? 0.985,
    });
  }

  function spawnRing(x, y, maxR, color, width = 8) {
    state.rings.push({ x, y, r: 12, maxR, color, width, life: 0.45, maxLife: 0.45 });
  }

  function spawnSplatters(count, kind) {
    for (let i = 0; i < count; i++) {
      state.splatters.push({
        x: 70 + rng() * 580,
        y: 180 + rng() * 760,
        r: kind === 'mud' ? (22 + rng() * 44) : (14 + rng() * 26),
        vy: kind === 'mud' ? (12 + rng() * 24) : (48 + rng() * 70),
        alpha: kind === 'mud' ? (0.86 + rng() * 0.14) : (0.62 + rng() * 0.28),
        kind,
        seed: rng() * 100,
      });
    }
  }

  function spawnExplosionBurst(power, originY = -30, scale = 1) {
    const sparkCount = Math.round((14 + power * 6) * scale);
    const smokeCount = Math.round((6 + power * 2.2) * scale);
    const paperCount = Math.round((10 + power * 4.5) * scale);

    for (let i = 0; i < sparkCount; i++) {
      const a = -Math.PI * rng();
      const spd = (180 + rng() * (220 + power * 75)) * scale;
      spawnParticle({
        x: (rng() - 0.5) * 30,
        y: originY + (rng() - 0.5) * 20,
        vx: Math.cos(a) * spd * (rng() < 0.5 ? 1 : -1) * 0.9,
        vy: -Math.abs(Math.sin(a) * spd) - 80,
        g: 1100,
        size: 3 + rng() * (3 + power * 0.4),
        color: rng() < 0.45 ? '#fff59d' : (rng() < 0.7 ? '#ff9800' : '#ff3d00'),
        life: 0.35 + rng() * 0.55,
        kind: 'spark',
      });
    }
    for (let i = 0; i < smokeCount; i++) {
      const a = rng() * Math.PI * 2;
      const spd = 40 + rng() * (70 + power * 18);
      spawnParticle({
        x: (rng() - 0.5) * 50,
        y: originY - rng() * 30,
        vx: Math.cos(a) * spd,
        vy: -45 - rng() * (90 + power * 16),
        g: -40,
        size: 18 + rng() * (18 + power * 3.5),
        color: power >= 6.5 ? '#4a4a52' : '#cfd4dc',
        alpha: 0.72,
        life: 0.8 + rng() * 0.9,
        kind: 'smoke',
        drag: 0.95,
      });
    }
    for (let i = 0; i < paperCount; i++) {
      const a = -Math.PI * rng();
      const spd = 140 + rng() * (200 + power * 45);
      spawnParticle({
        x: (rng() - 0.5) * 40,
        y: originY - 10,
        vx: (rng() - 0.5) * spd * 1.6,
        vy: -120 - rng() * spd,
        g: 420,
        size: 7 + rng() * 7,
        color: rng() < 0.78 ? '#e53935' : '#ffd54f',
        life: 1.2 + rng() * 1.1,
        kind: 'paper',
        drag: 0.96,
      });
    }
    spawnRing(0, originY, (80 + power * 34) * scale, power >= 8 ? '#fff3e0' : '#ffcc80', 6 + power * 0.7);
  }

  function triggerBoom() {
    const fc = getFirecracker();
    const sc = getScene();
    const p = fc.power;

    state.phase = 'boom';
    state.phaseTime = 0;
    state.quip = getAftermathQuip(sc.id, fc);

    // 彩蛋：热闹市区 -> 警察直接抓捕没收
    if (sc.id === 'downtown') {
      state.police.active = true;
      state.police.t = 0;
      state.police.officerX = 430;
      state.police.sealed = false;
      state.police.carriedAway = false;
      state.police.showNotice = false;
      emit('siren', { sceneId: sc.id });
      return;
    }

    // 常规 / 井盖爆炸
    state.shake = clamp(4 + p * 3.8, 4, 48);
    state.flash = clamp(0.18 + p * 0.075, 0.2, 0.95);
    emit('boom', { sfx: fc.boomSfx, power: p, sceneId: sc.id, firecrackerId: fc.id });

    // 连发 / 二踢脚 / 火箭特殊标记
    if (fc.multiPops) {
      state.multiRemaining = fc.multiPops - 1;
      state.multiTimer = 0.22;
      emit('multi_pop', { count: fc.multiPops });
    } else if (fc.multiDuration) {
      state.multiRemaining = 18;
      state.multiTimer = 0.09;
      emit('multi_pop', { duration: fc.multiDuration });
    }
    if (fc.twoStage) {
      state.stage2Pending = true;
      state.stage2Time = 0.35;
    }
    if (fc.isRocket) {
      state.rocketLaunched = true;
      emit('rocket_launch', { sceneId: sc.id });
    }

    spawnExplosionBurst(p, -26, 1);

    // --- 按场景计算物理差距 ---
    const obj = state.obj;
    obj.scorch = clamp(p / 10, 0.15, 1);

    if (sc.id === 'basin' || sc.id === 'bucket' || sc.id === 'manhole') {
      // 严格随 power 单调递增的形变和峰值高度
      if (fc.isRocket && sc.spaceCapable) {
        state.space.active = true;
        state.space.progress = 0;
        state.space.altitude = 0;
        state.bannerText = sc.spaceBanner || '已进入近地轨道';
        obj.vy = -2600;
        obj.vAngle = 14;
        obj.dent = 1.0;
        obj.peakHeight = 4200;
        obj.crater = 0.95;
        if (sc.id === 'bucket') obj.flowerSplit = 0.85;
        emit('space_enter', { sceneId: sc.id });
      } else if (p <= 2.1) {
        // 低威力：原地剧烈哆嗦、微掀一角
        const factor = p; // 1 or 2
        obj.vy = -(160 + factor * 110);
        obj.vAngle = (rng() < 0.5 ? 1 : -1) * (1.2 + factor * 0.9);
        obj.maxBounces = 1;
        obj.dent = Number((0.04 + factor * 0.03).toFixed(3));
        obj.peakHeight = Math.round((obj.vy * obj.vy) / (2 * GRAVITY));
      } else if (p <= 5.5) {
        // 中威力（3.2 - 4.8）：腾空高速翻滚 + 弹跳 2 次 + 轻中度凹瘪
        obj.vy = -(640 + p * 125);
        obj.vx = (rng() - 0.5) * 90;
        obj.vAngle = (rng() < 0.5 ? 1 : -1) * (6 + p * 1.4);
        obj.maxBounces = 2;
        obj.dent = Number(clamp(0.14 + p * 0.065, 0.2, 0.48).toFixed(3));
        obj.peakHeight = Math.round((obj.vy * obj.vy) / (2 * GRAVITY));
      } else {
        // 高威力（6.5 - 9.2）：冲出屏幕上沿消失 1.2-1.6s，砸回地面大窟窿/严重形变
        obj.vy = -(1450 + p * 120);
        obj.vx = (rng() - 0.5) * 70;
        obj.vAngle = (rng() < 0.5 ? 1 : -1) * (11 + p * 1.2);
        obj.maxBounces = 2;
        obj.offscreenWait = clamp(1.0 + (p - 6) * 0.16, 1.15, 1.6);
        obj.dent = Number(clamp(0.56 + (p - 6) * 0.095, 0.6, 0.92).toFixed(3));
        obj.hole = sc.id === 'basin';
        if (sc.id === 'bucket') obj.flowerSplit = clamp((p - 5.5) / 3.8, 0.45, 1.0);
        obj.crater = clamp((p - 5) / 5, 0.35, 0.85);
        obj.peakHeight = Math.round(900 + p * 160);
      }
    } else if (sc.id === 'cabbage') {
      emit('crunch', { power: p });
      obj.dent = Number(clamp(p / 12, 0.08, 1).toFixed(3));
      obj.peakHeight = Math.round(40 + p * 65);
      obj.charred = p >= 6.5;
      obj.crater = fc.isRocket ? 0.8 : (p >= 6.5 ? 0.4 : 0);
      const leafCount = fc.isRocket ? 72 : Math.round(4 + p * 6.5);
      for (let i = 0; i < leafCount; i++) {
        const spd = 120 + rng() * (160 + p * 60);
        spawnParticle({
          x: (rng() - 0.5) * 60,
          y: -55 + (rng() - 0.5) * 40,
          vx: (rng() - 0.5) * spd * 2.1,
          vy: -160 - rng() * spd * 1.2,
          g: 360,
          size: 14 + rng() * 18,
          color: rng() < 0.65 ? '#66bb6a' : (rng() < 0.85 ? '#a5d6a7' : '#e8f5e9'),
          life: 1.5 + rng() * 1.4,
          kind: 'leaf',
          drag: 0.96,
        });
      }
    } else if (sc.id === 'water') {
      emit('splash', { power: p });
      obj.dent = Number(clamp(p / 12, 0.08, 1).toFixed(3));
      obj.peakHeight = Math.round(50 + p * 80);
      obj.waterEmpty = fc.isRocket;
      const dropCount = Math.round(14 + p * 8);
      for (let i = 0; i < dropCount; i++) {
        const spd = 150 + rng() * (180 + p * 65);
        spawnParticle({
          x: (rng() - 0.5) * 70,
          y: -115,
          vx: (rng() - 0.5) * (120 + p * 35),
          vy: -220 - rng() * spd * 1.35,
          g: 1200,
          size: 6 + rng() * (6 + p * 0.8),
          color: rng() < 0.6 ? '#e1f5fe' : '#81d4fa',
          life: 0.9 + rng() * 0.9,
          kind: 'water',
        });
      }
      if (p >= 3) {
        spawnSplatters(Math.round(3 + p * 1.1), 'water');
      }
      if (p >= 6.5) {
        // 炸飞一条一脸懵圈的大红鲤鱼
        state.fish.active = true;
        state.fish.x = 0;
        state.fish.y = -115;
        state.fish.vx = (rng() - 0.5) * 90;
        state.fish.vy = -(760 + p * 52);
        state.fish.angle = -0.5;
        state.fish.vAngle = (rng() < 0.5 ? 1 : -1) * (8 + p * 0.5);
        state.fish.landed = false;
      }
      if (fc.isRocket) {
        // 蒸腾巨型白雾蘑菇云
        for (let i = 0; i < 36; i++) {
          spawnParticle({
            x: (rng() - 0.5) * 140,
            y: -180 - rng() * 240,
            vx: (rng() - 0.5) * 110,
            vy: -90 - rng() * 140,
            g: -35,
            size: 36 + rng() * 48,
            color: '#f5faff',
            alpha: 0.82,
            life: 1.8 + rng() * 1.2,
            kind: 'smoke',
            drag: 0.95,
          });
        }
      }
    } else if (sc.id === 'cowdung') {
      emit('splat', { power: p });
      obj.dent = Number(clamp(p / 12, 0.08, 1).toFixed(3));
      obj.peakHeight = Math.round(35 + p * 60);
      obj.crater = p >= 6.5 ? 0.5 : 0;
      const mudCount = Math.round(12 + p * 7);
      for (let i = 0; i < mudCount; i++) {
        const spd = 140 + rng() * (180 + p * 55);
        spawnParticle({
          x: (rng() - 0.5) * 55,
          y: -36,
          vx: (rng() - 0.5) * spd * 1.8,
          vy: -160 - rng() * spd * 1.2,
          g: 1050,
          size: 8 + rng() * (8 + p * 0.9),
          color: fc.isRocket && rng() < 0.35 ? '#ffb300' : (rng() < 0.6 ? '#5d4037' : '#795548'),
          life: 1.0 + rng() * 0.9,
          kind: 'mud',
        });
      }
      if (p >= 3) {
        spawnSplatters(fc.isRocket ? 16 : Math.round(3 + p * 1.2), 'mud');
      }
    } else if (sc.id === 'snow') {
      emit('crunch', { power: p });
      obj.dent = Number(clamp(p / 12, 0.08, 1).toFixed(3));
      obj.peakHeight = Math.round(45 + p * 70);
      if (fc.isRocket) {
        obj.springBloom = true;
        // 炸出满屏春花
        const colors = ['#ff80ab', '#ffd54f', '#ff8a65', '#ce93d8', '#81c784'];
        for (let i = 0; i < 48; i++) {
          spawnParticle({
            x: (rng() - 0.5) * 160,
            y: -60 - rng() * 80,
            vx: (rng() - 0.5) * 380,
            vy: -220 - rng() * 420,
            g: 320,
            size: 11 + rng() * 11,
            color: colors[i % colors.length],
            life: 1.8 + rng() * 1.4,
            kind: 'flower',
            drag: 0.96,
          });
        }
      } else {
        if (p >= 3 && p <= 5.5) {
          obj.headDetached = true;
          obj.vy = -(520 + p * 95);
          obj.vx = (rng() - 0.5) * 110;
          obj.vAngle = (rng() < 0.5 ? 1 : -1) * 7;
          obj.maxBounces = 2;
        } else if (p > 5.5) {
          obj.headDetached = true;
          obj.crater = 0.75;
          obj.vy = -(920 + p * 60);
          obj.vx = (rng() - 0.5) * 130;
          obj.vAngle = 10;
          obj.maxBounces = 2;
        }
        const snowCount = Math.round(18 + p * 9);
        for (let i = 0; i < snowCount; i++) {
          const spd = 120 + rng() * (180 + p * 55);
          spawnParticle({
            x: (rng() - 0.5) * 80,
            y: -70 + (rng() - 0.5) * 50,
            vx: (rng() - 0.5) * spd * 2,
            vy: -150 - rng() * spd * 1.2,
            g: 480,
            size: 6 + rng() * 10,
            color: '#ffffff',
            life: 1.1 + rng() * 1.1,
            kind: 'snow',
            drag: 0.96,
          });
        }
      }
    }
  }

  function step(dt) {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);
    if (safeDt <= 0) return;

    state.totalTime += safeDt;
    state.phaseTime += safeDt;

    const fc = getFirecracker();
    const sc = getScene();

    // 震屏衰减
    if (state.shake > 0.1) {
      state.shake *= Math.pow(0.04, safeDt);
      state.shakeX = (rng() - 0.5) * 2 * state.shake;
      state.shakeY = (rng() - 0.5) * 2 * state.shake;
    } else {
      state.shake = 0;
      state.shakeX = 0;
      state.shakeY = 0;
    }
    if (state.flash > 0) {
      state.flash = Math.max(0, state.flash - safeDt * 2.6);
    }

    // 1) FUSE 阶段
    if (state.phase === 'fuse') {
      state.fuseProgress = clamp(state.phaseTime / Math.max(0.05, state.fuseDuration), 0, 1);

      // 引信火星
      if (rng() < 0.75) {
        spawnParticle({
          x: 16 + (rng() - 0.5) * 10,
          y: -92 + state.fuseProgress * 22,
          vx: (rng() - 0.5) * 180,
          vy: -80 - rng() * 140,
          g: 700,
          size: 3 + rng() * 3.5,
          color: rng() < 0.5 ? '#fff59d' : '#ff6d00',
          life: 0.18 + rng() * 0.22,
          kind: 'spark',
        });
      }

      // 火箭最后 0.45s 尾焰蓄力喷射
      if (fc.isRocket && state.fuseDuration - state.phaseTime <= 0.45) {
        state.shake = Math.max(state.shake, 4.5);
        for (let i = 0; i < 3; i++) {
          spawnParticle({
            x: (rng() - 0.5) * 24,
            y: -12,
            vx: (rng() - 0.5) * 120,
            vy: 80 + rng() * 160,
            g: -60,
            size: 10 + rng() * 10,
            color: rng() < 0.5 ? '#ffab00' : '#ff3d00',
            life: 0.2 + rng() * 0.18,
            kind: 'flame',
          });
        }
      }

      // 热闹市区彩蛋：引信刚烧 0.55s（或 70%）直接被警察抓获
      const policeTriggerAt = Math.min(0.6, state.fuseDuration * 0.72);
      if (sc.id === 'downtown' && state.phaseTime >= policeTriggerAt) {
        triggerBoom();
      } else if (state.phaseTime >= state.fuseDuration) {
        triggerBoom();
      }
    }

    // 2) BOOM 阶段
    if (state.phase === 'boom') {
      if (state.police.active) {
        const pol = state.police;
        pol.t += safeDt;
        pol.sirenPhase += safeDt * 9;
        // 警察冲到鞭炮旁
        if (pol.t < 0.65) {
          pol.officerX = 430 + (90 - 430) * clamp(pol.t / 0.55, 0, 1);
        } else if (pol.t < 1.35) {
          pol.officerX = 90;
          pol.sealed = true;
        } else if (pol.t < 2.2) {
          pol.carriedAway = true;
          pol.carryOffset = clamp((pol.t - 1.35) / 0.85, 0, 1);
          pol.officerX = 90 + pol.carryOffset * 360;
        } else {
          pol.showNotice = true;
          state.phase = 'aftermath';
          state.phaseTime = 0;
        }
      } else {
        // 二踢脚第二响
        if (state.stage2Pending && state.phaseTime >= state.stage2Time) {
          state.stage2Pending = false;
          state.shake = Math.max(state.shake, 26);
          state.flash = Math.max(state.flash, 0.72);
          emit('boom', { sfx: 'boom_big', power: fc.power * 1.25, sceneId: sc.id, stage: 2 });
          spawnExplosionBurst(fc.power * 1.2, Math.min(-240, state.obj.y - 40), 1.1);
          if (state.obj.vy > -520) state.obj.vy -= 420;
        }

        // 小金鱼 / 大地红连环响
        if (state.multiRemaining > 0) {
          state.multiTimer -= safeDt;
          if (state.multiTimer <= 0) {
            state.multiRemaining--;
            state.multiTimer = fc.multiDuration ? 0.095 : 0.22;
            state.shake = Math.max(state.shake, fc.multiDuration ? 16 : 9);
            state.flash = Math.max(state.flash, 0.35);
            spawnExplosionBurst(fc.multiDuration ? 4.5 : 2.6, -24 + (rng() - 0.5) * 40, 0.65);
            if ((sc.id === 'basin' || sc.id === 'bucket' || sc.id === 'manhole') && !state.obj.inOffscreen) {
              state.obj.vy = Math.min(state.obj.vy, -320 - rng() * 240);
            }
          }
        }

        // 太空镜头推进
        if (state.space.active) {
          state.space.progress = clamp(state.space.progress + safeDt * 0.42, 0, 1);
          state.space.altitude = Math.round(state.space.progress * 420); // km
          state.space.orbitAngle += safeDt * 0.9;
          state.obj.angle += state.obj.vAngle * safeDt * (1 - state.space.progress * 0.78);
          state.obj.y = -320 * Math.min(1, state.space.progress * 1.6);
          if (state.space.progress > 0.78) {
            state.space.bannerAlpha = clamp((state.space.progress - 0.78) / 0.22, 0, 1);
          }
          // 推进火箭尾焰粒子
          if (state.space.progress < 0.72) {
            for (let i = 0; i < 2; i++) {
              spawnParticle({
                x: (rng() - 0.5) * 28,
                y: state.obj.y + 45,
                vx: (rng() - 0.5) * 90,
                vy: 260 + rng() * 220,
                g: 0,
                size: 12 + rng() * 14,
                color: rng() < 0.5 ? '#ffd54f' : '#ff5722',
                life: 0.25 + rng() * 0.2,
                kind: 'flame',
              });
            }
          }
          if (state.phaseTime >= 3.2) {
            state.phase = 'aftermath';
            state.phaseTime = 0;
          }
        } else {
          // 常规抛体物理（铁盆 / 铁桶 / 井盖 / 雪人脑袋）
          const obj = state.obj;
          const isFlyingTarget = sc.id === 'basin' || sc.id === 'bucket' || sc.id === 'manhole' || (sc.id === 'snow' && obj.headDetached);

          if (isFlyingTarget) {
            if (obj.inOffscreen) {
              obj.offscreenWait -= safeDt;
              if (obj.offscreenWait <= 0) {
                obj.inOffscreen = false;
                obj.offscreenDone = true;
                obj.y = -1120;
                obj.vy = 1150;
                obj.x = (rng() - 0.5) * 30;
              }
            } else if (obj.y < 0 || obj.vy < 0) {
              obj.x += obj.vx * safeDt;
              obj.y += obj.vy * safeDt;
              obj.vy += GRAVITY * safeDt;
              obj.angle += obj.vAngle * safeDt;
              if (-obj.y > obj.peakHeight) obj.peakHeight = Math.round(-obj.y);

              // 高威力飞出屏幕顶部暂隐
              if (obj.offscreenWait > 0 && !obj.offscreenDone && obj.y < -1050) {
                obj.inOffscreen = true;
              }

              // 落地碰撞
              if (obj.y >= 0 && obj.vy > 0) {
                obj.y = 0;
                const heavy = fc.power >= 6 || obj.offscreenDone;
                if (sc.id === 'basin' || sc.id === 'bucket' || sc.id === 'manhole') {
                  emit('clang', { heavy });
                }
                state.shake = Math.max(state.shake, heavy ? 22 : (fc.power >= 3 ? 10 : 3));
                if (obj.bounces < obj.maxBounces && Math.abs(obj.vy) > 180) {
                  obj.bounces++;
                  obj.vy = -obj.vy * (heavy ? 0.34 : 0.42);
                  obj.vx *= 0.65;
                  obj.vAngle *= 0.55;
                } else {
                  obj.vy = 0;
                  obj.vx = 0;
                  obj.vAngle = 0;
                  // 落稳时收束角度
                  obj.angle = sc.id === 'basin' && fc.power >= 3 ? (obj.dent > 0.5 ? 0.14 : -0.08) : 0;
                }
              }
            }
          }

          // 水缸鲤鱼抛体
          if (state.fish.active && !state.fish.landed) {
            state.fish.x += state.fish.vx * safeDt;
            state.fish.y += state.fish.vy * safeDt;
            state.fish.vy += GRAVITY * 0.85 * safeDt;
            state.fish.angle += state.fish.vAngle * safeDt;
            if (state.fish.y >= -110 && state.fish.vy > 0) {
              state.fish.y = -110;
              state.fish.landed = true;
              emit('splash', { power: 2 });
            }
          }

          // 判断 boom 阶段结束进入 aftermath
          const targetSettled = !isFlyingTarget || (!obj.inOffscreen && obj.y >= 0 && Math.abs(obj.vy) < 1);
          const fishSettled = !state.fish.active || state.fish.landed;
          const minBoomDur = fc.multiDuration ? 2.3 : (fc.twoStage ? 1.55 : 1.15);
          if (state.phaseTime >= minBoomDur && targetSettled && fishSettled && state.multiRemaining <= 0 && !state.stage2Pending) {
            state.phase = 'aftermath';
            state.phaseTime = 0;
          }
          // 安全兜底，防止任何组合卡在 boom
          if (state.phaseTime >= 5.2) {
            if (isFlyingTarget) {
              obj.inOffscreen = false;
              obj.y = 0;
              obj.vy = 0;
              obj.vx = 0;
              obj.vAngle = 0;
            }
            state.phase = 'aftermath';
            state.phaseTime = 0;
          }
        }
      }
    }

    // 3) AFTERMATH 持续微动画（太空漂浮 / 残烟冒出）
    if (state.phase === 'aftermath') {
      if (state.space.active) {
        state.space.orbitAngle += safeDt * 0.65;
        state.obj.angle += safeDt * 0.8;
        state.space.bannerAlpha = 1;
      } else if (!state.police.active && fc.power >= 4) {
        state.obj.smokeTimer += safeDt;
        if (state.obj.smokeTimer >= 0.24) {
          state.obj.smokeTimer = 0;
          spawnParticle({
            x: (rng() - 0.5) * 32,
            y: -40,
            vx: (rng() - 0.5) * 20,
            vy: -36 - rng() * 28,
            g: -15,
            size: 14 + rng() * 14,
            color: '#6e737d',
            alpha: 0.42,
            life: 1.4,
            kind: 'smoke',
            drag: 0.97,
          });
        }
      }
    }

    // 更新粒子
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.life -= safeDt;
      if (pt.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      pt.vx *= Math.pow(pt.drag, safeDt * 60);
      pt.vy = pt.vy * Math.pow(pt.drag, safeDt * 60) + pt.g * safeDt;
      pt.x += pt.vx * safeDt;
      pt.y += pt.vy * safeDt;
      pt.rot += pt.vRot * safeDt;
      // 地面反弹/停住
      if (pt.kind !== 'smoke' && pt.kind !== 'flame' && pt.y > 16) {
        pt.y = 16;
        pt.vy *= -0.28;
        pt.vx *= 0.6;
      }
    }

    // 更新冲击波环
    for (let i = state.rings.length - 1; i >= 0; i--) {
      const ring = state.rings[i];
      ring.life -= safeDt;
      if (ring.life <= 0) {
        state.rings.splice(i, 1);
        continue;
      }
      const prog = 1 - ring.life / ring.maxLife;
      ring.r = 12 + (ring.maxR - 12) * (1 - Math.pow(1 - prog, 2.4));
    }

    // 更新镜头糊屏水花/泥点（缓慢滑落）
    for (let i = state.splatters.length - 1; i >= 0; i--) {
      const sp = state.splatters[i];
      sp.y += sp.vy * safeDt;
      sp.vy *= Math.pow(0.92, safeDt * 10);
      if (sp.kind === 'water') {
        sp.alpha = Math.max(0, sp.alpha - safeDt * 0.14);
      } else {
        sp.alpha = Math.max(0.25, sp.alpha - safeDt * 0.04);
      }
      if (sp.alpha <= 0.02 || sp.y > 1120) {
        state.splatters.splice(i, 1);
      }
    }
  }

  return {
    state,
    getFirecracker,
    getScene,
    selectScene,
    selectFirecracker,
    ignite,
    reset,
    step,
    consumeEvents,
  };
}
