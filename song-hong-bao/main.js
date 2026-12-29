/// <reference path="./.dy/dy.d.ts" />
// 这个红包我不收：按互动内容容器规范（container.md）做的双场景 Canvas 2D：
//   - Feed 页（scenes/feed.js）和详情页（scenes/detail.js）是同一个互动内容实例，共用画布和计分
//   - Feed 首屏上报后预加载详情分包，切到详情才读取关卡并挂载
//   - 生命周期只用 dy.onLifecycleChange：注册时同步拿到当前场景，之后切页、切后台、回前台都走它；还没收到场景（null）时按 Feed 处理
//   - 布局按安全区快照：优先 dy.watchSafeArea，旧 SDK 用 getSafeArea + onSafeAreaChange。没有快照时按 Feed / 详情各自的保守留边
//   - 同步初始化时先拿 dy.deferFeedReady() 的 ready，首屏贴图到齐、点按接好后调用它，标记 SDK 首屏就绪
//   - 详情入口是 Feed 里自绘的「进详情玩」按钮（openplay.json 的 customDetailEntryButton + dy.enterDetail()）
//     外竖里竖默认自绘；宿主「进入详情」只在改用平台主按钮时出现，当前没有改
// 通过全局 dy 使用已接入的能力（接口见 .dy/dy.d.ts）；文字绘制在画布上，中文字体随包提供（fonts/）。

import { createGameProgress } from './cloud-progress.js';
import { createLayerCache } from './layer-cache.js';
import { pointerToCanvasUV } from './pointer-coordinates.js';
import { createScene as createFeedScene } from './scenes/feed.js';
import { RELATIVES } from './data.js';
import { onVisibility, loadDeferred } from './hongbao.js';

const ready = dy.deferFeedReady();

const TITLE = '这个红包我不收';
const W = 720;
const H = 1560;
const MIN_HIT = 88;
// 没有宿主快照时的保守留边（设计坐标，container.md「安全区」）
const FALLBACK = {
  feed: { left: W * 0.2, top: H * 0.15, right: W * 0.8, bottom: H * 0.75 },
  detail: { left: W * 0.12, top: H * 0.15, right: W * 0.88, bottom: H * 0.9 },
};

// ---------------- 画布和坐标 ----------------
const canvas = document.createElement('canvas');
document.body.appendChild(canvas);
const view = { dpr: 0, scale: 1, ox: 0, oy: 0 };
// 设计区以外还露出的部分（设计坐标），背景要铺进去，不留黑边
const bleed = { left: 0, top: 0, right: 0, bottom: 0 };

function applyCanvasSize() {
  const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
  const nextW = Math.max(1, Math.round(window.innerWidth * nextDpr));
  const nextH = Math.max(1, Math.round(window.innerHeight * nextDpr));
  if (view.dpr === nextDpr && canvas.width === nextW && canvas.height === nextH) return false;
  view.dpr = nextDpr;
  if (canvas.width !== nextW) canvas.width = nextW;
  if (canvas.height !== nextH) canvas.height = nextH;
  view.scale = Math.min(canvas.width / W, canvas.height / H);
  view.ox = (canvas.width - W * view.scale) / 2;
  view.oy = (canvas.height - H * view.scale) / 2;
  bleed.left = bleed.right = view.ox / view.scale;
  bleed.top = bleed.bottom = view.oy / view.scale;
  return true;
}

// 先确定主画布尺寸再取 2D 上下文，避免首屏重复重建底层 RenderBuffer。
applyCanvasSize();
const ctx = canvas.getContext('2d');
// Feed 和详情的兜底留边不同，按当前要显示的场景取
let layoutScene = 'feed';
let snapshot = typeof dy.watchSafeArea === 'function' ? null : dy.getSafeArea();
let box = layoutBox();
let font = 'sans-serif';
let display = 'sans-serif';

// 逻辑像素（安全区快照）换成设计坐标 720×1560
function toDesign(x, y) {
  return { x: (x * view.dpr - view.ox) / view.scale, y: (y * view.dpr - view.oy) / view.scale };
}

function pointerToDesign(e) {
  const point = pointerToCanvasUV(e, canvas);
  if (!point) return null;
  return { x: (point.x * canvas.width - view.ox) / view.scale, y: (point.y * canvas.height - view.oy) / view.scale };
}

function designRect(rect) {
  const a = toDesign(rect.left, rect.top);
  const b = toDesign(rect.right, rect.bottom);
  return { left: a.x, top: a.y, right: b.x, bottom: b.y };
}

function usable(rect) {
  return rect.right - rect.left >= MIN_HIT * 2 && rect.bottom - rect.top >= MIN_HIT * 3;
}

// layoutBox 是能放按钮和文字的最大矩形：在 safeArea 里，避开每一块 avoidAreas；放不下时为 null
function layoutBox() {
  if (!snapshot) return FALLBACK[layoutScene];
  const safe = designRect(snapshot.safeArea);
  let candidates = [{ left: Math.max(0, safe.left), top: Math.max(0, safe.top), right: Math.min(W, safe.right), bottom: Math.min(H, safe.bottom) }];
  snapshot.avoidAreas.forEach(function (raw) {
    const avoid = designRect(raw);
    candidates = candidates
      .flatMap(function (r) {
        const left = Math.max(r.left, avoid.left);
        const top = Math.max(r.top, avoid.top);
        const right = Math.min(r.right, avoid.right);
        const bottom = Math.min(r.bottom, avoid.bottom);
        if (left >= right || top >= bottom) return [r];
        return [
          { left: r.left, top: r.top, right: left, bottom: r.bottom },
          { left: right, top: r.top, right: r.right, bottom: r.bottom },
          { left: r.left, top: r.top, right: r.right, bottom: top },
          { left: r.left, top: bottom, right: r.right, bottom: r.bottom },
        ];
      })
      .filter(usable);
  });
  return candidates.reduce(function (best, r) {
    return !best || (r.right - r.left) * (r.bottom - r.top) > (best.right - best.left) * (best.bottom - best.top) ? r : best;
  }, null);
}

// ---------------- 共享状态（Feed 和详情页共用） ----------------
const progress = createGameProgress(invalidate, RELATIVES.map(function (r) { return r.key; }));
const store = {
  get best() { return progress.best; },
  get met() { return progress.met; },
  recordBest: progress.record,
  meet: progress.meet,
};

let lastVibrateAt = 0;

const app = {
  title: TITLE,
  W: W,
  H: H,
  canvas: canvas,
  store: store,
  createLayerCache,
  get dpr() {
    return view.dpr || 1;
  },
  get font() {
    return font;
  },
  get display() {
    return display;
  },
  bleed: bleed,
  // box 是当前能放按钮和文字的矩形（设计坐标），放不下时为 null
  get box() {
    return box;
  },
  invalidate,
  applyDesignTransform(target) {
    target.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  },
  vibrate() {
    if (typeof dy.vibrateShort !== 'function') return;
    const now = performance.now();
    // 节流震动 IPC，避免高频连点/拖动塞满宿主 Binder 队列。
    if (now - lastVibrateAt < 70) return;
    lastVibrateAt = now;
    dy.vibrateShort({});
  },
};

// ---------------- 场景按需加载和切换 ----------------
function loadDetailModule() {
  return import('./scenes/detail.js');
}

const loaded = { feed: createFeedScene };
let active = null;
let activeName = '';
let wanted = '';
let switching = null;
let loadFailed = false;
let readyCalled = false;
let detailPreloaded = false;
let paused = true;
let last = 0;
let frameId = null;

function prefetchDetailIfFeed() {
  if (detailPreloaded || paused || activeName !== 'feed' || wanted !== 'feed') return;
  detailPreloaded = true;
  loadDetailModule().catch(function (err) {
    detailPreloaded = false;
    console.warn('[scene] 详情分包预加载失败', err);
  });
}

function render() {
  if (paused) return;
  if (active) {
    active.render(ctx);
  } else {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#5A2A1A';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  if (wanted !== 'detail' || activeName === wanted || !box) return;
  app.applyDesignTransform(ctx);
  ctx.fillStyle = '#101218';
  ctx.fillRect(box.left, box.bottom - MIN_HIT, box.right - box.left, MIN_HIT);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '28px ' + font;
  ctx.fillText(loadFailed ? '详情加载失败，点此重试' : '正在加载详情…', (box.left + box.right) / 2, box.bottom - MIN_HIT / 2);
}

// 首个场景画出来、点按接好、有地方放按钮时调用 ready，只调一次
function markReady() {
  if (readyCalled || paused || !active || activeName !== wanted || !box) return;
  if (active.isReady && !active.isReady()) return;
  readyCalled = true;
  ready();
  setTimeout(function () {
    void progress.start();
    prefetchDetailIfFeed();
    loadDeferred();
    loadFonts();
  }, 0);
}

// switchScene 切到 name：加载中又来了切换时，加载完再切到最后要的那个
function switchScene(name) {
  if (name !== wanted) {
    active?.cancelPress?.();
    loadFailed = false;
    invalidate();
  }
  wanted = name;
  if (switching || name === activeName || loadFailed) return;
  if (loaded[name]) {
    if (active) active.unmount();
    layoutScene = name === 'detail' ? 'detail' : 'feed';
    box = layoutBox();
    active = loaded[name]();
    activeName = name;
    active.mount(app);
    render();
    markReady();
    invalidate();
    return;
  }
  switching = loadDetailModule()
    .then(async function (mod) {
      if (mod.prepareScene) await mod.prepareScene();
      return mod.createScene;
    })
    .then(function (createScene) {
      loaded[name] = createScene;
    })
    .catch(function (err) {
      console.warn('[scene] 加载失败', name, err);
      if (wanted === name) {
        loadFailed = true;
        invalidate();
      }
    })
    .then(function () {
      switching = null;
      switchScene(wanted);
    });
}

function relayout(sizeChanged) {
  const nextBox = layoutBox();
  const sameBox = nextBox === box || (nextBox && box &&
    nextBox.left === box.left && nextBox.top === box.top &&
    nextBox.right === box.right && nextBox.bottom === box.bottom);
  if (!sizeChanged && sameBox) return;
  box = nextBox;
  if (active && typeof active.onLayout === 'function') active.onLayout(sizeChanged);
  render();
  markReady();
}

function resize() {
  const sizeChanged = applyCanvasSize();
  if (typeof dy.watchSafeArea !== 'function') snapshot = dy.getSafeArea();
  relayout(sizeChanged);
}

// ---------------- 输入：只交给当前场景 ----------------
['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach(function (type) {
  canvas.addEventListener(type, function (e) {
    const point = pointerToDesign(e);
    if (paused || !point) return;
    if (loadFailed && wanted === 'detail' && box && type === 'pointerup' &&
        point.x >= box.left && point.x <= box.right && point.y >= box.bottom - MIN_HIT && point.y <= box.bottom) {
      loadFailed = false;
      switchScene(wanted);
      invalidate();
    } else if (active && activeName === wanted) {
      active.onPointer(type, point, e);
      // 场景在静止态（update 返回 false）停掉 RAF 后，非 move 输入保底唤醒一次重绘，避免结算/重开按钮点击后画面定格。
      if (type !== 'pointermove') invalidate();
    }
  });
});
window.addEventListener('resize', resize);
function onSafeArea(next) {
  snapshot = next || null;
  relayout(applyCanvasSize());
}
if (typeof dy.watchSafeArea === 'function') dy.watchSafeArea(onSafeArea);
else dy.onSafeAreaChange(onSafeArea);

function invalidate() {
  if (paused || frameId !== null) return;
  last = performance.now();
  frameId = requestAnimationFrame(frame);
}

function frame(now) {
  frameId = null;
  if (paused) return;
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  // update 返回 false 时场景已静止，等下一次输入或状态变化再画。
  const animating = active?.update && active.update(dt) !== false;
  render();
  markReady();
  if (animating && frameId === null) frameId = requestAnimationFrame(frame);
}

async function loadFont(path, name) {
  let family = dy.loadFont?.(path);
  if (!family && typeof FontFace === 'function' && document.fonts) {
    const face = await new FontFace(name, 'url(' + path + ')').load();
    document.fonts.add(face);
    family = face.family;
  }
  return family ? JSON.stringify(family) + ', sans-serif' : null;
}

function loadFonts() {
  loadFont('fonts/NotoSansSC-Bold-Subset.ttf', 'GameFont').then(function (f) {
    if (f) { font = f; invalidate(); }
  }).catch(function (err) { console.warn('[font] 正文字体加载失败', err); });
  loadFont('fonts/ZCOOLKuaiLe-Subset.ttf', 'GameDisplay').then(function (f) {
    if (f) { display = f; invalidate(); }
  }).catch(function (err) { console.warn('[font] 标题字体加载失败', err); });
}

// ---------------- 启动 ----------------
if (typeof dy.setPreferredFramesPerSecond === 'function') dy.setPreferredFramesPerSecond(60);
dy.onLifecycleChange(function (state) {
  paused = !state.visible;
  onVisibility(state.visible, state.scene ?? 'feed');
  if (paused) {
    active?.cancelPress?.();
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
    return;
  }
  if (state.type === 'show') void progress.start();
  switchScene(state.scene ?? 'feed');
  if (readyCalled && state.type === 'show') setTimeout(prefetchDetailIfFeed, 0);
  invalidate();
});
