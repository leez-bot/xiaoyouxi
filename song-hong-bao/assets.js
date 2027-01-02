// 包内贴图和音频。首屏只等背景、妈妈和首批候选亲戚，其余在后台加载。

import { RELATIVES } from './data.js';

const images = {};
const pending = {};

function loadImage(name, src) {
  if (images[name] || pending[name]) return pending[name] || Promise.resolve(images[name]);
  pending[name] = new Promise(function (resolve) {
    const img = typeof dy !== 'undefined' && typeof dy.createImage === 'function' ? dy.createImage() : new Image();
    img.onload = function () {
      images[name] = img;
      delete pending[name];
      resolve(img);
    };
    img.onerror = function () {
      delete pending[name];
      console.warn('[assets] 图片加载失败', src);
      resolve(null);
    };
    img.src = src;
  });
  return pending[name];
}

export function image(name) {
  return images[name] || null;
}

const FIRST = ['bg-hallway', 'mom-watch', 'mom-collect'];
const REST = ['bg-livingroom', 'mom-chat', 'mom-away', 'mom-like', 'hand-push', 'pocket-closed', 'pocket-open'];

function src(name) {
  return 'assets/' + name + (name.indexOf('bg-') === 0 ? '.jpg' : '.png');
}

// 首屏要用的图先到；回调里重绘
export function loadFirst(relKeys, onLoad) {
  const names = FIRST.concat(relKeys.map(function (k) { return 'rel-' + k; }));
  return Promise.all(names.map(function (n) { return loadImage(n, src(n)).then(onLoad); }));
}

export function loadRest(onLoad) {
  const names = REST.concat(RELATIVES.map(function (r) { return 'rel-' + r.key; }));
  return Promise.all(names.map(function (n) { return loadImage(n, src(n)).then(onLoad); }));
}

// ---------------- 音频：包内 MP3，运行时不合成 ----------------
const SFX = ['push', 'perfect', 'whiff', 'raise', 'take', 'heart', 'tell', 'fail', 'firecracker', 'gong', 'phone', 'grab', 'cheer'];
const pools = {};
let bgm = null;
let audioOn = false;
let wantBgm = false;
// 浏览器要用户点过才能出声；第一次点按后才播语音
let unlocked = false;
const BGM_VOLUME = 0.45;
const BGM_DUCK = 0.16;
let voice = null;
const voiceCache = {};

function makeAudio(path, loop) {
  if (typeof Audio !== 'function') return null;
  const a = new Audio(path);
  a.preload = 'auto';
  a.loop = !!loop;
  return a;
}

export function initAudio() {
  if (audioOn) return;
  audioOn = true;
  SFX.forEach(function (name) {
    pools[name] = { list: [makeAudio('audio/' + name + '.mp3')] };
  });
  bgm = makeAudio('audio/bgm.mp3', true);
  if (bgm) bgm.volume = BGM_VOLUME;
}

export function playSfx(name) {
  const pool = pools[name];
  if (!pool || !pool.list[0]) return;
  // 播完的元素再 play() 会从头开始，不需要改 currentTime
  let a = pool.list.find(function (x) { return x.ended || (x.paused && x.played.length === 0); });
  if (!a && pool.list.length < 4) {
    a = pool.list[0].cloneNode();
    pool.list.push(a);
  }
  if (!a) return;
  try {
    const p = a.play();
    if (p && p.catch) p.catch(function () {});
  } catch (e) { /* 宿主暂不允许出声时静默 */ }
}

export function setBgm(on) {
  wantBgm = on;
  if (!bgm) return;
  if (on) {
    const p = bgm.play();
    if (p && p.catch) p.catch(function () {});
  } else {
    bgm.pause();
  }
}

// 浏览器要求用户手势后才能出声；第一次点按时补一次
export function retryBgm() {
  unlocked = true;
  if (wantBgm && bgm && bgm.paused) setBgm(true);
}

export function isAudioUnlocked() {
  return unlocked;
}

function voicePlaying() {
  return !!(voice && !voice.paused && !voice.ended);
}

function syncBgmDuck() {
  if (bgm) bgm.volume = voicePlaying() ? BGM_DUCK : BGM_VOLUME;
}

export function stopVoice() {
  if (voice) {
    try { voice.pause(); } catch (e) { /* 忽略 */ }
    voice = null;
  }
  syncBgmDuck();
}

// 播一句人物语音；新的一句会打断上一句。语音播放期间背景音乐压低，但不关掉
export function playVoice(path) {
  if (!path || !unlocked || typeof Audio !== 'function') return false;
  stopVoice();
  let a = voiceCache[path];
  if (!a) {
    a = makeAudio(path);
    if (!a) return false;
    voiceCache[path] = a;
  }
  a.volume = 1;
  try { a.currentTime = 0; } catch (e) { /* 还没加载好时忽略 */ }
  voice = a;
  a.onended = function () { if (voice === a) { voice = null; syncBgmDuck(); } };
  try {
    const p = a.play();
    if (p && p.catch) p.catch(function () { if (voice === a) { voice = null; syncBgmDuck(); } });
  } catch (e) {
    voice = null;
  }
  syncBgmDuck();
  return voice === a;
}

// 提前把这次出场要用的口音加载好，第一句不至于晚半拍
export function preloadVoice(paths) {
  if (typeof Audio !== 'function') return;
  paths.forEach(function (path) {
    if (!voiceCache[path]) {
      const a = makeAudio(path);
      if (a) voiceCache[path] = a;
    }
  });
}
