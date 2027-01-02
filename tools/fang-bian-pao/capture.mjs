#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';

const OUT = '/workspace/xiaoyouxi-review';
await fs.mkdir(OUT, { recursive: true });

const PORT = 19222;
const chrome = spawn('google-chrome', [
  '--headless=new',
  '--no-sandbox',
  '--disable-gpu',
  '--disable-dev-shm-usage',
  `--remote-debugging-port=${PORT}`,
  '--window-size=390,844',
  'about:blank',
], { stdio: 'ignore' });

async function waitForWs() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await r.json();
      const page = list.find((t) => t.type === 'page');
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Chrome CDP not ready');
}

const wsUrl = await waitForWs();
const ws = new WebSocket(wsUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let msgId = 1;
const pending = new Map();
const errors = [];

ws.onmessage = (ev) => {
  const data = JSON.parse(ev.data);
  if (data.id && pending.has(data.id)) {
    const { res, rej } = pending.get(data.id);
    pending.delete(data.id);
    if (data.error) rej(new Error(data.error.message));
    else res(data.result);
  } else if (data.method === 'Runtime.exceptionThrown') {
    errors.push('EXCEPTION: ' + JSON.stringify(data.params.exceptionDetails?.text || data.params));
  } else if (data.method === 'Console.messageAdded' && data.params.message?.level === 'error') {
    errors.push('CONSOLE_ERR: ' + data.params.message.text);
  } else if (data.method === 'Log.entryAdded' && data.params.entry?.level === 'error') {
    errors.push('LOG_ERR: ' + data.params.entry.text);
  }
};

function send(method, params = {}) {
  const id = msgId++;
  return new Promise((res, rej) => {
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evalJs(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error('Eval error: ' + JSON.stringify(r.exceptionDetails));
  return r.result?.value;
}

async function snap(filename) {
  await new Promise((r) => setTimeout(r, 120));
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  await fs.writeFile(`${OUT}/${filename}`, Buffer.from(data, 'base64'));
  console.log('saved', `${OUT}/${filename}`);
}

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Console.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  });

  // 1. Feed 场景：bp-idle.png
  await send('Page.navigate', { url: 'http://127.0.0.1:18080/fang-bian-pao/' });
  await new Promise((r) => setTimeout(r, 900));
  await evalJs('document.fonts.ready.then(() => true)');
  await new Promise((r) => setTimeout(r, 250));
  await snap('bp-idle.png');

  // 2. 扣铁盆中高威力爆炸/铁盆腾空翻滚：二踢脚或大鱼雷
  await evalJs(`(() => {
    const c = window.__FBP_CTRL__;
    c.selectScene('basin');
    c.selectFirecracker('ertijiao');
    c.ignite();
    c.stepTo(1.52); // 引信1.1s + 0.42s，铁盆正在空中高速翻滚+二段爆火花
  })()`);
  await snap('bp-basin-boom.png');

  // 3. 火箭扣铁盆 -> 外太空近地轨道
  await evalJs(`(() => {
    const c = window.__FBP_CTRL__;
    c.selectScene('basin');
    c.selectFirecracker('rocket');
    c.ignite();
    c.stepTo(4.6); // 太空模式完整展开 + 横幅显现
  })()`);
  await snap('bp-basin-space.png');

  // 4. 水缸大鱼雷炸飞红鲤鱼 + 水柱水花糊屏
  await evalJs(`(() => {
    const c = window.__FBP_CTRL__;
    c.selectScene('water');
    c.selectFirecracker('yulei');
    c.ignite();
    c.stepTo(1.65); // 鱼正高飞空中翻跟头 + 水柱喷涌 + 水花溅屏幕
  })()`);
  await snap('bp-cowdung-or-water.png');

  // 5. 热闹市区彩蛋：警察冲出 + 红蓝警灯 + 已缴获封条
  await evalJs(`(() => {
    const c = window.__FBP_CTRL__;
    c.selectScene('downtown');
    c.selectFirecracker('rocket');
    c.ignite();
    c.stepTo(1.55); // 警察贴上「已缴获」红封条 + 大喊气泡 + 红蓝警灯
  })()`);
  await snap('bp-downtown-police.png');

  // 6. 验证 ?scene=detail 加载无报错
  await send('Page.navigate', { url: 'http://127.0.0.1:18080/fang-bian-pao/?scene=detail' });
  await new Promise((r) => setTimeout(r, 800));
  const detailLoaded = await evalJs('Boolean(window.__FBP_CTRL__)');
  console.log('detailLoaded:', detailLoaded);
  console.log('errors count:', errors.length);
  if (errors.length) console.log(errors.join('\n'));
} finally {
  ws.close();
  chrome.kill('SIGKILL');
}
