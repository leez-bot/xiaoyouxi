// 点鞭炮解压模拟器 — 音频池与首次点击解锁

const SFX_LIST = [
  'fuse',
  'boom_tiny',
  'boom_small',
  'boom_mid',
  'boom_big',
  'boom_mega',
  'multi_pop',
  'rocket',
  'clang_light',
  'clang_heavy',
  'splash',
  'splat',
  'crunch',
  'siren',
];

const pools = new Map();
let bgm = null;
let unlocked = false;
let muted = false;
let visible = true;
let fuseAudio = null;

function createAudio(src, loop = false, volume = 0.85) {
  const a = new Audio(src);
  a.preload = 'auto';
  a.loop = loop;
  a.volume = volume;
  return a;
}

export function initAudio() {
  if (pools.size > 0) return;
  for (const name of SFX_LIST) {
    const arr = [];
    const copies = name.startsWith('boom') || name.startsWith('clang') ? 3 : 2;
    for (let i = 0; i < copies; i++) {
      arr.push(createAudio('audio/' + name + '.mp3', false, name === 'fuse' ? 0.65 : 0.9));
    }
    pools.set(name, { list: arr, idx: 0 });
  }
  bgm = createAudio('audio/bgm.mp3', true, 0.22);
}

export function unlockAudio() {
  initAudio();
  if (unlocked) {
    if (!muted && visible && bgm && bgm.paused) {
      bgm.play().catch(() => {});
    }
    return;
  }
  unlocked = true;
  if (!muted && visible && bgm) {
    bgm.play().catch(() => {});
  }
}

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  if (muted) {
    stopFuse();
    if (bgm) bgm.pause();
  } else if (unlocked && visible && bgm) {
    bgm.play().catch(() => {});
  }
  return muted;
}

export function setVisible(isVis) {
  visible = !!isVis;
  if (!visible) {
    stopFuse();
    if (bgm) bgm.pause();
  } else if (unlocked && !muted && bgm) {
    bgm.play().catch(() => {});
  }
}

export function playSfx(name, volume) {
  if (!unlocked || muted || !visible) return;
  initAudio();
  const entry = pools.get(name);
  if (!entry) return;
  const a = entry.list[entry.idx];
  entry.idx = (entry.idx + 1) % entry.list.length;
  try {
    a.currentTime = 0;
    if (typeof volume === 'number') a.volume = volume;
    a.play().catch(() => {});
    if (name === 'fuse') fuseAudio = a;
  } catch {
    // ignore autoplay errors
  }
}

export function stopFuse() {
  if (!fuseAudio) return;
  try {
    fuseAudio.pause();
    fuseAudio.currentTime = 0;
  } catch {
    // ignore
  }
  fuseAudio = null;
}
