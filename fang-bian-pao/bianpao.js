// 点鞭炮解压模拟器 — 连接状态机、渲染、音效与双场景交互
import { FIRECRACKERS, SCENES } from './data.js';
import { createGame } from './game.js';
import { LAYOUT, getFuseTipPos, renderFrame } from './render.js';
import { unlockAudio, isMuted, toggleMute, setVisible, playSfx, stopFuse } from './assets.js';

const game = createGame({ sceneId: 'basin', firecrackerId: 'leiwang' });

const ui = {
  sceneScroll: 0,
  fcScroll: 220, // 默认把雷王居中可见
  isDetail: false,
  get muted() {
    return isMuted();
  },
  dragIncense: { active: false, x: 540, y: 895 },
};

function maxScroll(strip, count) {
  const totalW = 12 + count * (strip.cardW + strip.gap) - strip.gap;
  return Math.max(0, totalW - strip.w);
}

function clampScroll(val, strip, count) {
  return Math.max(0, Math.min(maxScroll(strip, count), val));
}

function centerItemInStrip(index, strip, count) {
  const itemCenter = 6 + index * (strip.cardW + strip.gap) + strip.cardW / 2;
  return clampScroll(itemCenter - strip.w / 2, strip, count);
}

function hitRect(p, r) {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

function hitCircle(p, c) {
  const dx = p.x - c.cx;
  const dy = p.y - c.cy;
  return dx * dx + dy * dy <= (c.r + 12) * (c.r + 12);
}

function hitStripCard(p, strip, items, scrollX) {
  if (!hitRect(p, strip)) return null;
  for (let i = 0; i < items.length; i++) {
    const x = strip.x + 6 + i * (strip.cardW + strip.gap) - scrollX;
    if (p.x >= x && p.x <= x + strip.cardW) {
      return { item: items[i], index: i };
    }
  }
  return null;
}

function processEvents(app) {
  const events = game.consumeEvents();
  for (const ev of events) {
    if (ev.type === 'fuse_start') {
      playSfx('fuse');
    } else if (ev.type === 'boom') {
      stopFuse();
      playSfx(ev.sfx || 'boom_mid');
      app?.vibrate?.();
    } else if (ev.type === 'multi_pop') {
      playSfx('multi_pop');
    } else if (ev.type === 'rocket_launch') {
      playSfx('rocket');
      app?.vibrate?.();
    } else if (ev.type === 'clang') {
      playSfx(ev.heavy ? 'clang_heavy' : 'clang_light');
      if (ev.heavy) app?.vibrate?.();
    } else if (ev.type === 'splash') {
      playSfx('splash');
    } else if (ev.type === 'splat') {
      playSfx('splat');
    } else if (ev.type === 'crunch') {
      playSfx('crunch');
    } else if (ev.type === 'siren') {
      stopFuse();
      playSfx('siren');
      app?.vibrate?.();
    }
  }
}

export function onVisibility(visible) {
  setVisible(visible);
}

export function createController({ isDetail = false } = {}) {
  let app = null;

  function selectSceneById(id) {
    const idx = SCENES.findIndex((s) => s.id === id);
    if (idx < 0) return;
    stopFuse();
    game.selectScene(id);
    ui.sceneScroll = centerItemInStrip(idx, LAYOUT.sceneStrip, SCENES.length);
    app?.invalidate?.();
  }

  function selectFirecrackerById(id) {
    const idx = FIRECRACKERS.findIndex((f) => f.id === id);
    if (idx < 0) return;
    stopFuse();
    game.selectFirecracker(id);
    ui.fcScroll = centerItemInStrip(idx, LAYOUT.fcStrip, FIRECRACKERS.length);
    app?.invalidate?.();
  }

  function handleTap(p) {
    unlockAudio();

    // 1. 静音按钮
    if (hitCircle(p, LAYOUT.muteBtn)) {
      toggleMute();
      app?.invalidate?.();
      return true;
    }

    // 2. 热闹市区《春节文明提示单》上的「换个地方放」按钮
    if (game.state.sceneId === 'downtown' && game.state.police.showNotice && hitRect(p, LAYOUT.noticeBtn)) {
      selectSceneById('basin');
      return true;
    }

    // 3. 场景选择条
    const scHit = hitStripCard(p, LAYOUT.sceneStrip, SCENES, ui.sceneScroll);
    if (scHit) {
      selectSceneById(scHit.item.id);
      return true;
    }

    // 4. 鞭炮选择条
    const fcHit = hitStripCard(p, LAYOUT.fcStrip, FIRECRACKERS, ui.fcScroll);
    if (fcHit) {
      selectFirecrackerById(fcHit.item.id);
      return true;
    }

    // 5. 底部大按钮（点燃 / 再来一发）
    if (hitRect(p, LAYOUT.actionBtn)) {
      if (game.state.phase === 'idle') {
        game.ignite();
      } else if (game.state.phase === 'aftermath') {
        if (game.state.sceneId === 'downtown' && game.state.police.showNotice) {
          game.reset();
        } else {
          game.ignite();
        }
      }
      processEvents(app);
      app?.invalidate?.();
      return true;
    }

    // 6. 点击主舞台中央目标/鞭炮也能直接点燃或再来一发
    if (p.y > 200 && p.y < LAYOUT.stageBottom - 20) {
      if (game.state.phase === 'idle') {
        game.ignite();
        processEvents(app);
        app?.invalidate?.();
        return true;
      }
    }

    return false;
  }

  return {
    mount(hostApp) {
      app = hostApp;
      ui.isDetail = isDetail;
      // 对齐当前选中卡片
      const sIdx = SCENES.findIndex((s) => s.id === game.state.sceneId);
      const fIdx = FIRECRACKERS.findIndex((f) => f.id === game.state.firecrackerId);
      if (sIdx >= 0) ui.sceneScroll = centerItemInStrip(sIdx, LAYOUT.sceneStrip, SCENES.length);
      if (fIdx >= 0) ui.fcScroll = centerItemInStrip(fIdx, LAYOUT.fcStrip, FIRECRACKERS.length);
      if (typeof window !== 'undefined') {
        window.__FBP_CTRL__ = {
          game,
          selectScene: selectSceneById,
          selectFirecracker: selectFirecrackerById,
          ignite: () => { game.ignite(); processEvents(app); app?.invalidate?.(); },
          stepTo: (sec) => {
            const steps = Math.round(sec * 60);
            for (let i = 0; i < steps; i++) game.step(1 / 60);
            game.consumeEvents();
            app?.invalidate?.();
          },
        };
      }
    },
    unmount() {
      ui.dragIncense.active = false;
      app = null;
    },
    update(dt) {
      game.step(dt);
      processEvents(app);
      // 保持轻柔环境动画（雪花、水波、香头微动、太空漂浮、残烟）
      return true;
    },
    render(ctx) {
      if (!app) return;
      renderFrame(ctx, game, ui, app);
    },
    handleTap,
    scrollSceneBy(dx) {
      ui.sceneScroll = clampScroll(ui.sceneScroll - dx, LAYOUT.sceneStrip, SCENES.length);
      app?.invalidate?.();
    },
    scrollFcBy(dx) {
      ui.fcScroll = clampScroll(ui.fcScroll - dx, LAYOUT.fcStrip, FIRECRACKERS.length);
      app?.invalidate?.();
    },
    hitStrip(p) {
      if (hitRect(p, LAYOUT.sceneStrip)) return 'scene';
      if (hitRect(p, LAYOUT.fcStrip)) return 'fc';
      return null;
    },
    isNearIncense(p) {
      if (game.state.phase !== 'idle') return false;
      const dx = p.x - 580;
      const dy = p.y - 930;
      return dx * dx + dy * dy <= 130 * 130;
    },
    moveIncense(p) {
      ui.dragIncense.active = true;
      ui.dragIncense.x = p.x;
      ui.dragIncense.y = p.y;
      const tip = getFuseTipPos(game.state);
      const dx = p.x - tip.x;
      const dy = p.y - tip.y;
      if (dx * dx + dy * dy <= 76 * 76 && game.state.phase === 'idle') {
        unlockAudio();
        ui.dragIncense.active = false;
        game.ignite();
        processEvents(app);
      }
      app?.invalidate?.();
    },
    releaseIncense() {
      ui.dragIncense.active = false;
      app?.invalidate?.();
    },
    cancelPress() {
      ui.dragIncense.active = false;
    },
  };
}
