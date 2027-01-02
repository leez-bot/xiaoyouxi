// 点鞭炮解压模拟器 — 720×1560 竖屏国潮插画风 Canvas 渲染
import { FIRECRACKERS, SCENES } from './data.js';

export const W = 720;
export const H = 1560;

// 底部控制区固定设计坐标（避开顶部安全区，完整落在 720×1560 内）
export const LAYOUT = {
  muteBtn: { cx: 660, cy: 76, r: 30 },
  stageBottom: 1082,
  dock: { x: 16, y: 1086, w: 688, h: 452, r: 28 },
  sceneStrip: { x: 28, y: 1112, w: 664, h: 104, cardW: 118, cardH: 96, gap: 12 },
  fcStrip: { x: 28, y: 1232, w: 664, h: 120, cardW: 118, cardH: 112, gap: 12 },
  actionBtn: { x: 126, y: 1374, w: 468, h: 104, r: 52 },
  noticeBtn: { x: 210, y: 742, w: 300, h: 72, r: 36 },
};

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// 按字形 actualBoundingBox 视觉中心对齐绘制单行混合文字
function drawGlyphCenteredText(ctx, text, x, cy, align = 'center') {
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  const m = ctx.measureText(text);
  const asc = m.actualBoundingBoxAscent || 14;
  const desc = m.actualBoundingBoxDescent || 4;
  ctx.fillText(text, x, cy + (asc - desc) / 2);
}

// 自动换行文字
function drawWrappedText(ctx, text, cx, y, maxW, lineH) {
  const chars = [...text];
  const lines = [];
  let cur = '';
  for (const ch of chars) {
    const test = cur + ch;
    if (ctx.measureText(test).width > maxW && cur.length > 0) {
      lines.push(cur);
      cur = ch;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  const startY = y - ((lines.length - 1) * lineH) / 2;
  for (let i = 0; i < lines.length; i++) {
    drawGlyphCenteredText(ctx, lines[i], cx, startY + i * lineH, 'center');
  }
}

export function getFuseTipPos(state) {
  const sc = SCENES.find((s) => s.id === state.sceneId) || SCENES[0];
  const gy = sc.groundY;
  const cx = W / 2;
  if (state.sceneId === 'water') return { x: cx + 18, y: gy - 178 };
  if (state.sceneId === 'cabbage') return { x: cx + 16, y: gy - 148 };
  if (state.sceneId === 'cowdung') return { x: cx + 16, y: gy - 115 };
  if (state.sceneId === 'bucket') return { x: cx + 18, y: gy - 178 };
  if (state.sceneId === 'snow') return { x: cx + 18, y: gy - 120 };
  if (state.sceneId === 'basin') return { x: cx + 148, y: gy - 20 };
  if (state.sceneId === 'manhole') return { x: cx + 18, y: gy - 84 };
  return { x: cx + 18, y: gy - 108 };
}

export function renderFrame(ctx, game, ui, app) {
  const st = game.state;
  const sc = game.getScene();
  const fc = game.getFirecracker();
  const fontBody = app.font || 'sans-serif';
  const fontDisplay = app.display || fontBody;
  const bleed = app.bleed || { left: 0, top: 0, right: 0, bottom: 0 };

  ctx.save();
  app.applyDesignTransform(ctx);

  // 全屏底色铺满 bleed，避免黑边
  ctx.fillStyle = st.space.active && st.space.progress > 0.35 ? '#060918' : '#2c0d0d';
  ctx.fillRect(-bleed.left - 4, -bleed.top - 4, W + bleed.left + bleed.right + 8, H + bleed.top + bleed.bottom + 8);

  // ====== 1. 主舞台（带震屏偏移）======
  ctx.save();
  ctx.beginPath();
  ctx.rect(-bleed.left - 4, -bleed.top - 4, W + bleed.left + bleed.right + 8, LAYOUT.stageBottom + bleed.top + 12);
  ctx.clip();

  ctx.translate(st.shakeX, st.shakeY);

  if (st.space.active && st.space.progress > 0.02) {
    drawSpaceBackground(ctx, st, bleed);
  } else {
    drawSceneBackground(ctx, sc.id, st, bleed, fontBody, fontDisplay);
  }

  // 舞台主体：目标物、鞭炮、警察、特效
  const cx = W / 2;
  const gy = sc.groundY;

  if (st.space.active && st.space.progress > 0.2) {
    // 太空中的翻滚物体
    const objScreenY = 560 - Math.sin(st.space.orbitAngle) * 26;
    ctx.save();
    ctx.translate(cx + Math.cos(st.space.orbitAngle * 0.7) * 22, objScreenY);
    ctx.rotate(st.obj.angle);
    if (sc.id === 'basin') drawBasinGraphic(ctx, st.obj, 1.05);
    else if (sc.id === 'bucket') drawBucketGraphic(ctx, st.obj, 1.05);
    else drawManholeGraphic(ctx, st.obj, 1.15);
    ctx.restore();

    // 太空粒子（推进火焰）
    drawParticles(ctx, st, cx, 780);
  } else {
    // 地面焦痕 / 弹坑
    if (st.obj.scorch > 0 && !st.police.active) {
      drawScorchAndCrater(ctx, cx, gy, st.obj);
    }

    // 绘制场景目标与鞭炮（按层级顺序）
    drawStageObjects(ctx, sc.id, fc, st, cx, gy, fontDisplay, fontBody);

    // 冲击波环 & 粒子
    drawRings(ctx, st, cx, gy);
    drawParticles(ctx, st, cx, gy);

    // 热闹市区警察彩蛋演出
    if (sc.id === 'downtown' && st.police.active) {
      drawPoliceScene(ctx, st, fc, cx, gy, fontDisplay, fontBody);
    }
  }

  // 第一人称点香手势（idle / fuse 阶段，且非警察抓捕中）
  if ((st.phase === 'idle' || st.phase === 'fuse') && !st.police.active && !st.space.active) {
    drawIncenseHand(ctx, st, ui, cx, gy);
  }

  // 镜头糊屏水滴 / 牛粪泥点
  if (st.splatters.length > 0) {
    drawScreenSplatters(ctx, st.splatters);
  }

  // 爆炸白闪
  if (st.flash > 0.01) {
    ctx.fillStyle = `rgba(255, 248, 225, ${Math.min(0.88, st.flash)})`;
    ctx.fillRect(-bleed.left - 20, -bleed.top - 20, W + bleed.left + bleed.right + 40, LAYOUT.stageBottom + bleed.top + 40);
  }

  // 热闹市区警灯红蓝边缘爆闪
  if (sc.id === 'downtown' && st.police.active && st.phase === 'boom') {
    const redOn = Math.sin(st.police.sirenPhase) > 0;
    const gL = ctx.createLinearGradient(0, 0, 180, 0);
    gL.addColorStop(0, redOn ? 'rgba(255, 23, 68, 0.55)' : 'rgba(41, 121, 255, 0.55)');
    gL.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gL;
    ctx.fillRect(0, 0, 180, LAYOUT.stageBottom);

    const gR = ctx.createLinearGradient(W, 0, W - 180, 0);
    gR.addColorStop(0, redOn ? 'rgba(41, 121, 255, 0.55)' : 'rgba(255, 23, 68, 0.55)');
    gR.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gR;
    ctx.fillRect(W - 180, 0, 180, LAYOUT.stageBottom);
  }

  ctx.restore(); // 结束主舞台 clip & shake

  // ====== 2. 趣味结果横幅 / 文明提示单 / 井盖提醒 ======
  if (st.space.active && st.space.bannerAlpha > 0.05) {
    drawSpaceBanner(ctx, st.bannerText, st.space.altitude, st.space.bannerAlpha, fontDisplay, fontBody);
  } else if (sc.id === 'downtown' && st.police.showNotice) {
    drawCivilNoticeCard(ctx, fontDisplay, fontBody);
  } else if (st.phase === 'aftermath' && st.quip && !st.police.active) {
    drawQuipBanner(ctx, st.quip, sc.id === 'manhole', fontDisplay, fontBody);
  }

  // ====== 3. 顶部极简 HUD（无分数、无计时）======
  drawTopHud(ctx, sc, fc, ui.muted, fontDisplay, fontBody);

  // ====== 4. 底部控制坞（场景条 + 鞭炮条 + 点燃大按钮）======
  drawBottomDock(ctx, st, sc, fc, ui, fontDisplay, fontBody);

  ctx.restore();
}

// ---------------- 背景绘制 ----------------
function drawSceneBackground(ctx, sceneId, st, bleed, fontBody, fontDisplay) {
  const topY = -bleed.top - 10;
  const stageH = LAYOUT.stageBottom - topY + 20;

  if (sceneId === 'basin' || sceneId === 'water' || sceneId === 'bucket') {
    // 喜庆红砖农家小院
    const sky = ctx.createLinearGradient(0, topY, 0, 620);
    sky.addColorStop(0, '#ffd89b');
    sky.addColorStop(0.55, '#f6a56e');
    sky.addColorStop(1, '#e87a5d');
    ctx.fillStyle = sky;
    ctx.fillRect(-bleed.left - 10, topY, W + bleed.left + bleed.right + 20, 680 - topY);

    // 远景院墙与瓦檐
    ctx.fillStyle = '#9c3d2d';
    ctx.fillRect(-bleed.left - 10, 440, W + bleed.left + bleed.right + 20, 290);
    // 砖缝纹理
    ctx.strokeStyle = 'rgba(72, 22, 16, 0.25)';
    ctx.lineWidth = 2;
    for (let y = 460; y < 720; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    // 屋檐瓦片
    ctx.fillStyle = '#4a3531';
    ctx.fillRect(-bleed.left - 10, 412, W + bleed.left + bleed.right + 20, 34);
    for (let x = -20; x < W + 40; x += 36) {
      ctx.beginPath();
      ctx.arc(x + 18, 446, 18, 0, Math.PI);
      ctx.fillStyle = '#382623';
      ctx.fill();
    }

    // 中间木门与春节红对联
    ctx.fillStyle = '#6b2e1e';
    roundRectPath(ctx, 250, 470, 220, 255, 8);
    ctx.fill();
    ctx.strokeStyle = '#3d170e';
    ctx.lineWidth = 4;
    ctx.stroke();
    // 门缝 & 铜门环
    ctx.beginPath();
    ctx.moveTo(360, 470);
    ctx.lineTo(360, 725);
    ctx.stroke();
    ctx.fillStyle = '#f5c542';
    ctx.beginPath();
    ctx.arc(342, 600, 8, 0, Math.PI * 2);
    ctx.arc(378, 600, 8, 0, Math.PI * 2);
    ctx.fill();
    // 福字菱形
    ctx.save();
    ctx.translate(360, 545);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#d32f2f';
    ctx.fillRect(-26, -26, 52, 52);
    ctx.strokeStyle = '#ffd54f';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-26, -26, 52, 52);
    ctx.restore();
    ctx.fillStyle = '#ffd54f';
    ctx.font = '700 28px ' + fontDisplay;
    drawGlyphCenteredText(ctx, '福', 360, 546);

    // 左右春联红纸
    ctx.fillStyle = '#c62828';
    ctx.fillRect(204, 488, 34, 215);
    ctx.fillRect(482, 488, 34, 215);
    ctx.strokeStyle = '#ffca28';
    ctx.lineWidth = 2;
    ctx.strokeRect(204, 488, 34, 215);
    ctx.strokeRect(482, 488, 34, 215);

    // 顶部喜庆红灯笼串
    drawLanternString(ctx, 210);

    // 院子红砖/青石地面
    const grd = ctx.createLinearGradient(0, 720, 0, LAYOUT.stageBottom);
    grd.addColorStop(0, '#c89b7b');
    grd.addColorStop(0.45, '#b17c5b');
    grd.addColorStop(1, '#84543a');
    ctx.fillStyle = grd;
    ctx.fillRect(-bleed.left - 10, 720, W + bleed.left + bleed.right + 20, LAYOUT.stageBottom - 700);
    // 地面透视砖线
    ctx.strokeStyle = 'rgba(70, 35, 20, 0.22)';
    ctx.lineWidth = 2;
    for (let y = 760; y < LAYOUT.stageBottom; y += 52) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
  } else if (sceneId === 'cabbage') {
    // 冬日农家菜园
    const sky = ctx.createLinearGradient(0, topY, 0, 680);
    sky.addColorStop(0, '#8ec5fc');
    sky.addColorStop(0.65, '#d4e7f7');
    sky.addColorStop(1, '#f4ebd0');
    ctx.fillStyle = sky;
    ctx.fillRect(-bleed.left - 10, topY, W + bleed.left + bleed.right + 20, 700 - topY);

    // 远山与农舍轮廓
    ctx.fillStyle = '#9db5a3';
    ctx.beginPath();
    ctx.moveTo(-20, 640);
    ctx.quadraticCurveTo(180, 520, 380, 620);
    ctx.quadraticCurveTo(560, 540, 750, 640);
    ctx.lineTo(750, 720);
    ctx.lineTo(-20, 720);
    ctx.closePath();
    ctx.fill();

    // 竹篱笆
    ctx.strokeStyle = '#8d6e63';
    ctx.lineWidth = 7;
    for (let x = 20; x < W; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 620);
      ctx.lineTo(x, 715);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, 645);
    ctx.lineTo(W, 645);
    ctx.moveTo(0, 688);
    ctx.lineTo(W, 688);
    ctx.stroke();

    // 田垄泥土
    const soil = ctx.createLinearGradient(0, 705, 0, LAYOUT.stageBottom);
    soil.addColorStop(0, '#8d6748');
    soil.addColorStop(0.5, '#6d4c33');
    soil.addColorStop(1, '#4e3422');
    ctx.fillStyle = soil;
    ctx.fillRect(-bleed.left - 10, 705, W + bleed.left + bleed.right + 20, LAYOUT.stageBottom - 690);
    // 远处的几颗小配角白菜
    drawMiniCabbage(ctx, 130, 775, 0.52);
    drawMiniCabbage(ctx, 595, 785, 0.55);
  } else if (sceneId === 'cowdung') {
    // 乡间夕阳土路
    const sky = ctx.createLinearGradient(0, topY, 0, 690);
    sky.addColorStop(0, '#f7b267');
    sky.addColorStop(0.55, '#f79d65');
    sky.addColorStop(1, '#f4845f');
    ctx.fillStyle = sky;
    ctx.fillRect(-bleed.left - 10, topY, W + bleed.left + bleed.right + 20, 710 - topY);

    // 夕阳圆盘
    ctx.fillStyle = 'rgba(255, 245, 196, 0.85)';
    ctx.beginPath();
    ctx.arc(540, 380, 62, 0, Math.PI * 2);
    ctx.fill();

    // 草坡与电线杆
    ctx.fillStyle = '#7c8f4e';
    ctx.fillRect(-bleed.left - 10, 640, W + bleed.left + bleed.right + 20, 100);
    ctx.fillStyle = '#5d4037';
    ctx.fillRect(110, 360, 14, 300);
    ctx.fillRect(78, 392, 78, 8);

    // 乡间黄土路
    const road = ctx.createLinearGradient(0, 710, 0, LAYOUT.stageBottom);
    road.addColorStop(0, '#cfa670');
    road.addColorStop(0.5, '#b68952');
    road.addColorStop(1, '#8c6239');
    ctx.fillStyle = road;
    ctx.fillRect(-bleed.left - 10, 710, W + bleed.left + bleed.right + 20, LAYOUT.stageBottom - 700);
    // 几丛冬草
    ctx.strokeStyle = '#687a3c';
    ctx.lineWidth = 4;
    for (const gx of [76, 155, 580, 645]) {
      ctx.beginPath();
      ctx.moveTo(gx, 745);
      ctx.lineTo(gx - 12, 715);
      ctx.moveTo(gx, 745);
      ctx.lineTo(gx + 10, 712);
      ctx.stroke();
    }
  } else if (sceneId === 'snow') {
    const spring = st.obj.springBloom;
    const sky = ctx.createLinearGradient(0, topY, 0, 710);
    if (spring) {
      sky.addColorStop(0, '#5ec2f2');
      sky.addColorStop(0.6, '#b3e5fc');
      sky.addColorStop(1, '#fff9c4');
    } else {
      sky.addColorStop(0, '#4f7cac');
      sky.addColorStop(0.55, '#8fb8de');
      sky.addColorStop(1, '#d9eaf7');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(-bleed.left - 10, topY, W + bleed.left + bleed.right + 20, 720 - topY);

    // 远景松树
    for (const tx of [95, 195, 545, 635]) {
      ctx.fillStyle = spring ? '#43a047' : '#3b6b5e';
      ctx.beginPath();
      ctx.moveTo(tx, 520);
      ctx.lineTo(tx - 48, 695);
      ctx.lineTo(tx + 48, 695);
      ctx.closePath();
      ctx.fill();
      if (!spring) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(tx, 520);
        ctx.lineTo(tx - 24, 595);
        ctx.lineTo(tx + 24, 595);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 雪地或春暖花开草地
    const grd = ctx.createLinearGradient(0, 695, 0, LAYOUT.stageBottom);
    if (spring) {
      grd.addColorStop(0, '#81c784');
      grd.addColorStop(0.5, '#66bb6a');
      grd.addColorStop(1, '#388e3c');
    } else {
      grd.addColorStop(0, '#f4faff');
      grd.addColorStop(0.5, '#ddecf8');
      grd.addColorStop(1, '#bdd6ec');
    }
    ctx.fillStyle = grd;
    ctx.fillRect(-bleed.left - 10, 695, W + bleed.left + bleed.right + 20, LAYOUT.stageBottom - 680);

    // 飘雪点缀（非春暖花开）
    if (!spring) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 24; i++) {
        const sx = ((i * 97 + st.totalTime * 22) % W);
        const sy = ((i * 63 + st.totalTime * 48) % 680) + 120;
        ctx.beginPath();
        ctx.arc(sx, sy, 3 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (sceneId === 'downtown') {
    // 热闹市区夜景 + 霓虹高楼 + 禁燃禁放区警示牌
    const sky = ctx.createLinearGradient(0, topY, 0, 720);
    sky.addColorStop(0, '#161b33');
    sky.addColorStop(0.55, '#2b2d5c');
    sky.addColorStop(1, '#4a3f78');
    ctx.fillStyle = sky;
    ctx.fillRect(-bleed.left - 10, topY, W + bleed.left + bleed.right + 20, 730 - topY);

    // 高楼大厦轮廓与灯光窗户
    const buildings = [
      { x: 10, w: 110, h: 420, c: '#23284d' },
      { x: 115, w: 130, h: 490, c: '#1b2042' },
      { x: 240, w: 105, h: 370, c: '#2a2e5a' },
      { x: 350, w: 140, h: 520, c: '#1f2447' },
      { x: 495, w: 115, h: 430, c: '#282c56' },
      { x: 605, w: 115, h: 460, c: '#1d2144' },
    ];
    for (const b of buildings) {
      const by = 720 - b.h;
      ctx.fillStyle = b.c;
      ctx.fillRect(b.x, by, b.w, b.h);
      ctx.fillStyle = '#ffe082';
      for (let wy = by + 26; wy < 680; wy += 32) {
        for (let wx = b.x + 14; wx < b.x + b.w - 18; wx += 24) {
          if (((wx + wy) % 3) !== 0) {
            ctx.fillRect(wx, wy, 12, 16);
          }
        }
      }
    }

    // 霓虹招牌
    ctx.fillStyle = '#ff4081';
    roundRectPath(ctx, 136, 490, 96, 36, 8);
    ctx.fill();
    ctx.fillStyle = '#00e5ff';
    roundRectPath(ctx, 492, 462, 112, 36, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 20px ' + fontBody;
    drawGlyphCenteredText(ctx, '年货大街', 184, 508);
    drawGlyphCenteredText(ctx, '中心广场', 548, 480);

    // 柏油马路与斑马线
    ctx.fillStyle = '#373b47';
    ctx.fillRect(-bleed.left - 10, 720, W + bleed.left + bleed.right + 20, LAYOUT.stageBottom - 700);
    ctx.fillStyle = '#e0e0e0';
    ctx.fillRect(-bleed.left - 10, 720, W + bleed.left + bleed.right + 20, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let x = 40; x < W; x += 110) {
      ctx.fillRect(x, 825, 62, 14);
    }

    // 醒目蓝白「禁燃禁放区」警示牌
    ctx.fillStyle = '#90a4ae';
    ctx.fillRect(574, 560, 12, 220);
    ctx.fillStyle = '#1565c0';
    roundRectPath(ctx, 486, 515, 190, 108, 12);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.stroke();
    // 红色禁燃斜杠圆圈
    ctx.strokeStyle = '#ff1744';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(522, 569, 20, 0, Math.PI * 2);
    ctx.moveTo(508, 555);
    ctx.lineTo(536, 583);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 22px ' + fontBody;
    drawGlyphCenteredText(ctx, '禁燃禁放', 606, 556);
    ctx.font = '700 18px ' + fontBody;
    drawGlyphCenteredText(ctx, '违者没收', 606, 588);
  } else {
    // 村口井盖：乡村水泥路 + 村口牌坊柱
    const sky = ctx.createLinearGradient(0, topY, 0, 700);
    sky.addColorStop(0, '#7ab8e8');
    sky.addColorStop(0.65, '#c5dff5');
    sky.addColorStop(1, '#f0e5cf');
    ctx.fillStyle = sky;
    ctx.fillRect(-bleed.left - 10, topY, W + bleed.left + bleed.right + 20, 710 - topY);

    // 村口石头牌坊轮廓
    ctx.fillStyle = '#c86a52';
    ctx.fillRect(104, 470, 26, 250);
    ctx.fillRect(590, 470, 26, 250);
    ctx.fillStyle = '#a83228';
    roundRectPath(ctx, 82, 430, 556, 46, 10);
    ctx.fill();
    ctx.fillStyle = '#ffd54f';
    ctx.font = '700 24px ' + fontDisplay;
    drawGlyphCenteredText(ctx, '平安新村', 360, 453);

    // 水泥路面
    const road = ctx.createLinearGradient(0, 710, 0, LAYOUT.stageBottom);
    road.addColorStop(0, '#b0b5bc');
    road.addColorStop(0.5, '#959ba3');
    road.addColorStop(1, '#727880');
    ctx.fillStyle = road;
    ctx.fillRect(-bleed.left - 10, 710, W + bleed.left + bleed.right + 20, LAYOUT.stageBottom - 690);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 755);
    ctx.lineTo(W, 755);
    ctx.stroke();
  }
}

function drawLanternString(ctx, y) {
  ctx.strokeStyle = '#6d1b1b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, y);
  ctx.quadraticCurveTo(W / 2, y + 48, W, y);
  ctx.stroke();

  const xs = [110, 270, 450, 610];
  for (const lx of xs) {
    const t = lx / W;
    const ly = y + 4 * t * (1 - t) * 48;
    ctx.fillStyle = '#d32f2f';
    ctx.beginPath();
    ctx.ellipse(lx, ly + 22, 22, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd54f';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffd54f';
    ctx.fillRect(lx - 8, ly + 2, 16, 5);
    ctx.fillRect(lx - 8, ly + 38, 16, 5);
    ctx.fillRect(lx - 2, ly + 43, 4, 14);
  }
}

function drawMiniCabbage(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = '#4caf50';
  ctx.beginPath();
  ctx.ellipse(-28, -22, 34, 28, -0.35, 0, Math.PI * 2);
  ctx.ellipse(28, -22, 34, 28, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#81c784';
  ctx.beginPath();
  ctx.ellipse(0, -30, 38, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---------------- 太空背景切换 ----------------
function drawSpaceBackground(ctx, st, bleed) {
  const p = st.space.progress; // 0..1
  const topY = -bleed.top - 10;
  const h = LAYOUT.stageBottom - topY + 20;

  const sky = ctx.createLinearGradient(0, topY, 0, LAYOUT.stageBottom);
  if (p < 0.45) {
    sky.addColorStop(0, '#0d3b66');
    sky.addColorStop(0.55, '#3b82c4');
    sky.addColorStop(1, '#a2d2ff');
  } else {
    sky.addColorStop(0, '#030510');
    sky.addColorStop(0.6, '#091433');
    sky.addColorStop(1, '#153263');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(-bleed.left - 10, topY, W + bleed.left + bleed.right + 20, h);

  // 高空云层向下高速掠过
  if (p < 0.65) {
    const cloudAlpha = Math.max(0, 1 - p / 0.65) * 0.7;
    ctx.fillStyle = `rgba(255,255,255,${cloudAlpha})`;
    for (let i = 0; i < 7; i++) {
      const cy = ((i * 190 + p * 1600) % 1150) - 50;
      const cx = (i * 143) % W;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 110, 36, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 璀璨星海
  if (p > 0.25) {
    const starAlpha = Math.min(1, (p - 0.25) / 0.45);
    for (let i = 0; i < 75; i++) {
      const sx = (i * 137.5) % W;
      const sy = ((i * 89.3) % 920) + 40;
      const twinkle = 0.55 + 0.45 * Math.sin(st.totalTime * 4 + i);
      ctx.fillStyle = `rgba(255,255,255,${starAlpha * twinkle})`;
      ctx.beginPath();
      ctx.arc(sx, sy, (i % 4 === 0) ? 2.8 : 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 弧形蓝色地球 + 发光大气层
  if (p > 0.35) {
    const ep = Math.min(1, (p - 0.35) / 0.5);
    const earthY = 1660 - ep * 220;
    const earthR = 540;
    // 大气层光晕
    const halo = ctx.createRadialGradient(W / 2, earthY, earthR - 10, W / 2, earthY, earthR + 55);
    halo.addColorStop(0, 'rgba(64, 196, 255, 0.75)');
    halo.addColorStop(0.5, 'rgba(33, 150, 243, 0.25)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(W / 2, earthY, earthR + 55, 0, Math.PI * 2);
    ctx.fill();

    // 地球本体
    const eg = ctx.createRadialGradient(W / 2 - 120, earthY - 380, 60, W / 2, earthY, earthR);
    eg.addColorStop(0, '#4fc3f7');
    eg.addColorStop(0.45, '#1976d2');
    eg.addColorStop(1, '#0d2b5c');
    ctx.fillStyle = eg;
    ctx.beginPath();
    ctx.arc(W / 2, earthY, earthR, 0, Math.PI * 2);
    ctx.fill();

    // 陆地与云带（裁剪在地球圆内）
    ctx.save();
    ctx.beginPath();
    ctx.arc(W / 2, earthY, earthR, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(102, 187, 106, 0.55)';
    ctx.beginPath();
    ctx.ellipse(260, earthY - 410, 120, 56, -0.25, 0, Math.PI * 2);
    ctx.ellipse(510, earthY - 390, 95, 48, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.ellipse(380, earthY - 455, 190, 28, -0.08, 0, Math.PI * 2);
    ctx.ellipse(190, earthY - 430, 120, 20, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// ---------------- 焦痕与弹坑 ----------------
function drawScorchAndCrater(ctx, cx, gy, obj) {
  ctx.save();
  ctx.translate(cx, gy + 8);
  const r = 68 + obj.scorch * 65;
  const g = ctx.createRadialGradient(0, 0, 8, 0, 0, r);
  g.addColorStop(0, `rgba(20, 14, 12, ${0.7 * obj.scorch})`);
  g.addColorStop(0.6, `rgba(40, 26, 20, ${0.35 * obj.scorch})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();

  if (obj.crater > 0.1) {
    const cr = 46 + obj.crater * 54;
    ctx.fillStyle = '#261a14';
    ctx.beginPath();
    ctx.ellipse(0, 4, cr, cr * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4e342e';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------- 舞台目标物与鞭炮 ----------------
function drawStageObjects(ctx, sceneId, fc, st, cx, gy) {
  const showFc = (st.phase === 'idle' || st.phase === 'fuse') || (sceneId === 'downtown' && st.police.active && !st.police.carriedAway);

  // 接触阴影
  if (!st.obj.inOffscreen) {
    const heightScale = Math.max(0.25, 1 + st.obj.y / 650);
    ctx.fillStyle = `rgba(20, 10, 5, ${0.28 * heightScale})`;
    ctx.beginPath();
    ctx.ellipse(cx + st.obj.x, gy + 12, 118 * heightScale, 26 * heightScale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (sceneId === 'basin') {
    // 先画倒扣大红搪瓷盆，再画从盆沿右下角探出的引信与火星
    if (!st.obj.inOffscreen) {
      ctx.save();
      ctx.translate(cx + st.obj.x, gy + st.obj.y - 38);
      ctx.rotate(st.obj.angle);
      drawBasinGraphic(ctx, st.obj, 1);
      ctx.restore();
    }
    if (showFc) {
      drawFirecrackerGraphic(ctx, fc, cx + 76, gy - 4, st, 1.0, true);
    }
  } else if (sceneId === 'cabbage') {
    drawCabbageGraphic(ctx, cx, gy, st.obj);
    if (showFc) {
      drawFirecrackerGraphic(ctx, fc, cx, gy - 92, st, 0.95, false);
    }
  } else if (sceneId === 'water') {
    drawWaterVatGraphic(ctx, cx, gy, st);
    if (showFc) {
      drawFirecrackerGraphic(ctx, fc, cx, gy - 125, st, 0.9, false);
    }
    if (st.fish.active) {
      drawKoiFish(ctx, cx + st.fish.x, gy + st.fish.y, st.fish.angle);
    }
  } else if (sceneId === 'cowdung') {
    drawCowDungGraphic(ctx, cx, gy, st);
    if (showFc) {
      drawFirecrackerGraphic(ctx, fc, cx, gy - 62, st, 0.92, false);
    }
  } else if (sceneId === 'bucket') {
    if (!st.obj.inOffscreen) {
      ctx.save();
      ctx.translate(cx + st.obj.x, gy + st.obj.y - 74);
      ctx.rotate(st.obj.angle);
      drawBucketGraphic(ctx, st.obj, 1);
      ctx.restore();
    }
    if (showFc) {
      drawFirecrackerGraphic(ctx, fc, cx, gy - 120, st, 0.92, false);
    }
  } else if (sceneId === 'snow') {
    drawSnowmanGraphic(ctx, cx, gy, st.obj);
    if (showFc) {
      drawFirecrackerGraphic(ctx, fc, cx + 6, gy - 68, st, 0.92, false);
    }
  } else if (sceneId === 'downtown') {
    if (showFc) {
      drawFirecrackerGraphic(ctx, fc, cx, gy - 46, st, 1.05, false);
    }
  } else if (sceneId === 'manhole') {
    if (!st.obj.inOffscreen) {
      ctx.save();
      ctx.translate(cx + st.obj.x, gy + st.obj.y - 6);
      ctx.rotate(st.obj.angle);
      drawManholeGraphic(ctx, st.obj, 1);
      ctx.restore();
    }
    if (showFc) {
      drawFirecrackerGraphic(ctx, fc, cx, gy - 30, st, 0.95, false);
    }
  }
}

// 大红搪瓷洗脸盆（支持按 dent 形变 & 高威力炸穿大窟窿）
function drawBasinGraphic(ctx, obj, scale = 1) {
  ctx.save();
  ctx.scale(scale, scale);
  const d = obj.dent || 0;
  const sx = 1 + d * 0.16;
  const sy = 1 - d * 0.24;
  ctx.scale(sx, sy);

  // 倒扣盆体
  const grad = ctx.createLinearGradient(-115, -60, 115, 40);
  grad.addColorStop(0, '#ef5350');
  grad.addColorStop(0.45, '#c62828');
  grad.addColorStop(1, '#7f1212');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-118, 36);
  ctx.quadraticCurveTo(-104, -52 + d * 24, -68, -62 + d * 28);
  // 顶部根据形变出现凹陷波折
  if (d > 0.2) {
    ctx.quadraticCurveTo(0, -64 + d * 52, 68, -62 + d * 18);
  } else {
    ctx.lineTo(68, -62);
  }
  ctx.quadraticCurveTo(104, -52 + d * 14, 118, 36);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#4e0d0d';
  ctx.lineWidth = 4;
  ctx.stroke();

  // 盆底白色搪瓷翻边
  ctx.fillStyle = '#fff8e1';
  ctx.beginPath();
  ctx.ellipse(0, 36, 124, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8d1c1c';
  ctx.lineWidth = 4;
  ctx.stroke();

  // 经典金色牡丹花纹装饰
  ctx.fillStyle = 'rgba(255, 213, 79, 0.85)';
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * 14, -12 + Math.sin(a) * 9, 10, 6, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ff6f00';
  ctx.beginPath();
  ctx.arc(0, -12, 6, 0, Math.PI * 2);
  ctx.fill();

  // 高威力炸出大窟窿与焦黑裂纹
  if (obj.hole) {
    ctx.fillStyle = '#1b1110';
    ctx.beginPath();
    ctx.moveTo(-26, -42);
    ctx.lineTo(-8, -56);
    ctx.lineTo(18, -48);
    ctx.lineTo(28, -28);
    ctx.lineTo(6, -18);
    ctx.lineTo(-22, -24);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffd54f';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.restore();
}

function drawCabbageGraphic(ctx, cx, gy, obj) {
  ctx.save();
  ctx.translate(cx, gy);
  if (obj.charred) {
    // 焦黑菜帮子残骸
    ctx.fillStyle = '#3e2723';
    ctx.beginPath();
    ctx.ellipse(0, -12, 54, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#558b2f';
    ctx.beginPath();
    ctx.ellipse(-26, -18, 22, 12, -0.4, 0, Math.PI * 2);
    ctx.ellipse(24, -16, 20, 11, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const open = obj.dent * 0.65;
  // 外层大菜叶
  ctx.fillStyle = '#43a047';
  ctx.strokeStyle = '#1b5e20';
  ctx.lineWidth = 3.5;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.rotate(side * (0.28 + open));
    ctx.beginPath();
    ctx.ellipse(side * 42, -58, 56, 68, side * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  // 饱满菜心
  const cg = ctx.createRadialGradient(0, -82, 12, 0, -64, 78);
  cg.addColorStop(0, '#f1f8e9');
  cg.addColorStop(0.55, '#aed581');
  cg.addColorStop(1, '#558b2f');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.ellipse(0, -68, 66, 78, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 菜帮白纹
  ctx.strokeStyle = '#f9fbe7';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.quadraticCurveTo(-12, -48, -22, -92);
  ctx.moveTo(0, -4);
  ctx.quadraticCurveTo(12, -48, 22, -92);
  ctx.stroke();

  if (obj.scorch > 0.1) {
    ctx.fillStyle = `rgba(30, 20, 15, ${Math.min(0.65, obj.scorch)})`;
    ctx.beginPath();
    ctx.ellipse(0, -96, 26 + obj.scorch * 18, 16 + obj.scorch * 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawWaterVatGraphic(ctx, cx, gy, st) {
  ctx.save();
  ctx.translate(cx, gy);
  // 青花/陶土大水缸
  const vg = ctx.createLinearGradient(-110, -140, 110, 0);
  vg.addColorStop(0, '#5c6bc0');
  vg.addColorStop(0.45, '#3949ab');
  vg.addColorStop(1, '#1a237e');
  ctx.fillStyle = vg;
  ctx.beginPath();
  ctx.moveTo(-98, -135);
  ctx.quadraticCurveTo(-132, -55, -86, 6);
  ctx.lineTo(86, 6);
  ctx.quadraticCurveTo(132, -55, 98, -135);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#0d1442';
  ctx.lineWidth = 4;
  ctx.stroke();

  // 青花祥云花纹
  ctx.strokeStyle = 'rgba(227, 242, 253, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(-40, -68, 20, 0.2, Math.PI * 1.4);
  ctx.arc(38, -62, 22, 0.4, Math.PI * 1.5);
  ctx.stroke();

  // 缸口与水面
  ctx.fillStyle = '#e8eaf6';
  ctx.beginPath();
  ctx.ellipse(0, -135, 102, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1a237e';
  ctx.lineWidth = 4;
  ctx.stroke();

  if (st.obj.waterEmpty) {
    ctx.fillStyle = '#263238';
    ctx.beginPath();
    ctx.ellipse(0, -134, 86, 19, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#29b6f6';
    ctx.beginPath();
    ctx.ellipse(0, -134, 88, 19, 0, 0, Math.PI * 2);
    ctx.fill();
    // 涟漪
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 2.5;
    const rr = 22 + Math.sin(st.totalTime * 4) * 8;
    ctx.beginPath();
    ctx.ellipse(0, -134, rr, rr * 0.24, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 爆炸时喷涌的白色水柱
  if (st.phase === 'boom' && !st.obj.waterEmpty) {
    const colH = Math.max(0, (1 - st.phaseTime / 1.1) * (120 + st.obj.dent * 380));
    if (colH > 10) {
      const wg = ctx.createLinearGradient(0, -135, 0, -135 - colH);
      wg.addColorStop(0, 'rgba(225, 245, 254, 0.92)');
      wg.addColorStop(1, 'rgba(255, 255, 255, 0.15)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.moveTo(-42, -135);
      ctx.quadraticCurveTo(-22, -135 - colH * 0.7, -54, -135 - colH);
      ctx.lineTo(54, -135 - colH);
      ctx.quadraticCurveTo(22, -135 - colH * 0.7, 42, -135);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawKoiFish(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // 鱼尾
  ctx.fillStyle = '#ff7043';
  ctx.beginPath();
  ctx.moveTo(-36, 0);
  ctx.lineTo(-64, -22);
  ctx.lineTo(-56, 0);
  ctx.lineTo(-64, 22);
  ctx.closePath();
  ctx.fill();
  // 大红鲤鱼身
  ctx.fillStyle = '#f44336';
  ctx.beginPath();
  ctx.ellipse(0, 0, 42, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7f0000';
  ctx.lineWidth = 3;
  ctx.stroke();
  // 白色花斑
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(-6, -4, 14, 9, 0.2, 0, Math.PI * 2);
  ctx.fill();
  // 一脸懵圈的大圆眼 + O型嘴
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(22, -5, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111111';
  ctx.beginPath();
  ctx.arc(24, -5, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#4e0d0d';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(36, 5, 4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawCowDungGraphic(ctx, cx, gy, st) {
  ctx.save();
  ctx.translate(cx, gy);
  const splat = st.obj.dent;
  const sx = 1 + splat * 0.48;
  const sy = Math.max(0.28, 1 - splat * 0.65);
  ctx.scale(sx, sy);

  // 三层经典盘旋牛粪
  const tiers = [
    { y: -12, rx: 92, ry: 28, c: '#5d4037' },
    { y: -36, rx: 66, ry: 22, c: '#6d4c41' },
    { y: -56, rx: 38, ry: 16, c: '#795548' },
  ];
  ctx.strokeStyle = '#3e2723';
  ctx.lineWidth = 3.5;
  for (const t of tiers) {
    ctx.fillStyle = t.c;
    ctx.beginPath();
    ctx.ellipse(0, t.y, t.rx, t.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // 小尖顶
  ctx.beginPath();
  ctx.moveTo(-14, -64);
  ctx.quadraticCurveTo(4, -86, 16, -62);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 热气波浪线（未炸前）
  if (st.phase === 'idle' || st.phase === 'fuse') {
    ctx.strokeStyle = 'rgba(255, 248, 225, 0.55)';
    ctx.lineWidth = 3;
    for (const ox of [-32, 0, 32]) {
      ctx.beginPath();
      const wave = Math.sin(st.totalTime * 3 + ox) * 6;
      ctx.moveTo(cx + ox, gy - 88);
      ctx.quadraticCurveTo(cx + ox + wave, gy - 114, cx + ox - wave, gy - 138);
      ctx.stroke();
    }
  }
}

function drawBucketGraphic(ctx, obj, scale = 1) {
  ctx.save();
  ctx.scale(scale, scale);
  const d = obj.dent || 0;
  const f = obj.flowerSplit || 0;

  if (f > 0.35) {
    // 炸成绽放的「铁皮花」
    ctx.fillStyle = '#90a4ae';
    ctx.strokeStyle = '#37474f';
    ctx.lineWidth = 3.5;
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI + (i / 5) * Math.PI;
      ctx.save();
      ctx.translate(0, 42);
      ctx.rotate(a * 0.72);
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(-28, -96 * (0.7 + f * 0.35));
      ctx.lineTo(0, -112 * (0.7 + f * 0.35));
      ctx.lineTo(28, -96 * (0.7 + f * 0.35));
      ctx.lineTo(18, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#263238';
    ctx.beginPath();
    ctx.ellipse(0, 46, 56, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.scale(1 + d * 0.14, 1 - d * 0.16);
  const bg = ctx.createLinearGradient(-76, -60, 76, 60);
  bg.addColorStop(0, '#cfd8dc');
  bg.addColorStop(0.5, '#90a4ae');
  bg.addColorStop(1, '#546e7a');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(-76, -68);
  ctx.lineTo(-58, 68);
  ctx.lineTo(58, 68);
  ctx.lineTo(76, -68);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#263238';
  ctx.lineWidth = 4;
  ctx.stroke();

  // 铁桶横向加强筋
  ctx.strokeStyle = 'rgba(38, 50, 56, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-69, -18);
  ctx.lineTo(69, -18);
  ctx.moveTo(-64, 24);
  ctx.lineTo(64, 24);
  ctx.stroke();

  // 桶口椭圆
  ctx.fillStyle = '#455a64';
  ctx.beginPath();
  ctx.ellipse(0, -68, 76, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#eceff1';
  ctx.lineWidth = 4;
  ctx.stroke();

  // 铁丝提手
  ctx.strokeStyle = '#37474f';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, -56, 78, 0.15, Math.PI - 0.15);
  ctx.stroke();
  ctx.restore();
}

function drawSnowmanGraphic(ctx, cx, gy, obj) {
  ctx.save();
  if (obj.springBloom) {
    // 火箭把雪融成春暖花开的小花丛
    const flowers = [
      { x: -110, y: -12, c: '#ff80ab' },
      { x: -52, y: -24, c: '#ffd54f' },
      { x: 10, y: -16, c: '#ff8a65' },
      { x: 76, y: -26, c: '#ce93d8' },
      { x: 132, y: -10, c: '#ff80ab' },
    ];
    for (const fl of flowers) {
      ctx.strokeStyle = '#2e7d32';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx + fl.x, gy + 8);
      ctx.lineTo(cx + fl.x, gy + fl.y - 16);
      ctx.stroke();
      ctx.fillStyle = fl.c;
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.arc(cx + fl.x + Math.cos(a) * 10, gy + fl.y - 20 + Math.sin(a) * 10, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fff59d';
      ctx.beginPath();
      ctx.arc(cx + fl.x, gy + fl.y - 20, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // 雪人下半身
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#b0cde0';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(cx, gy - 54, 78, 62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 红围巾
  ctx.fillStyle = '#e53935';
  roundRectPath(ctx, cx - 50, gy - 116, 100, 22, 10);
  ctx.fill();
  roundRectPath(ctx, cx + 16, gy - 102, 22, 52, 8);
  ctx.fill();

  // 雪人脑袋（中/高威力可炸飞）
  ctx.save();
  const hx = obj.headDetached ? cx + obj.x : cx;
  const hy = obj.headDetached ? gy - 154 + obj.y : gy - 154;
  ctx.translate(hx, hy);
  ctx.rotate(obj.headDetached ? obj.angle : 0);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#b0cde0';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 48, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 煤球眼睛
  ctx.fillStyle = '#263238';
  ctx.beginPath();
  ctx.arc(-16, -8, 5, 0, Math.PI * 2);
  ctx.arc(16, -8, 5, 0, Math.PI * 2);
  ctx.fill();
  // 胡萝卜鼻子
  ctx.fillStyle = '#ff7043';
  ctx.beginPath();
  ctx.moveTo(0, -2);
  ctx.lineTo(28, 6);
  ctx.lineTo(0, 12);
  ctx.closePath();
  ctx.fill();
  // 微笑嘴
  ctx.strokeStyle = '#263238';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 8, 16, 0.25, Math.PI - 0.25);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function drawManholeGraphic(ctx, obj, scale = 1) {
  ctx.save();
  ctx.scale(scale, scale);
  const flatY = obj.y < -20 ? 0.85 : 0.36; // 飞起来时翻面立体感更强
  ctx.fillStyle = '#455a64';
  ctx.strokeStyle = '#263238';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(0, 0, 108, 108 * flatY, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 同心铸铁花纹
  ctx.strokeStyle = '#78909c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 0, 82, 82 * flatY, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, 48, 48 * flatY, 0, 0, Math.PI * 2);
  ctx.stroke();
  // 网格纹路
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 48, Math.sin(a) * 48 * flatY);
    ctx.lineTo(Math.cos(a) * 82, Math.sin(a) * 82 * flatY);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------- 8 种鞭炮绘制 ----------------
function drawFirecrackerGraphic(ctx, fc, cx, cy, st, scale = 1, onlyFusePeeking = false) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  if (onlyFusePeeking) {
    // 扣铁盆时，只在盆沿露出一截弯曲的引信和火星
    ctx.strokeStyle = '#d7ccc8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(42, 4);
    ctx.quadraticCurveTo(64, -8, 72 - st.fuseProgress * 22, -16 + st.fuseProgress * 8);
    ctx.stroke();
    if (st.phase === 'fuse') {
      drawSparkStar(ctx, 72 - st.fuseProgress * 22, -16 + st.fuseProgress * 8, 13 + Math.sin(st.totalTime * 40) * 4);
    }
    ctx.restore();
    return;
  }

  // 鞭炮本体
  if (fc.id === 'shuai') {
    // 摔炮：圆滚滚金黄色小纸包
    ctx.fillStyle = '#f5b041';
    ctx.strokeStyle = '#873600';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -14, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-6, -30);
    ctx.lineTo(0, -48);
    ctx.lineTo(8, -30);
    ctx.fill();
    ctx.stroke();
  } else if (fc.id === 'ca') {
    // 擦炮：经典绿黄细纸管 + 红色擦火头
    ctx.fillStyle = '#52be80';
    ctx.strokeStyle = '#145a32';
    ctx.lineWidth = 3;
    roundRectPath(ctx, -10, -56, 20, 58, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f7dc6f';
    ctx.fillRect(-10, -34, 20, 14);
    ctx.fillStyle = '#e74c3c';
    ctx.beginPath();
    ctx.arc(0, -58, 9, 0, Math.PI * 2);
    ctx.fill();
  } else if (fc.id === 'jinyu') {
    // 小金鱼：三连小炮捆
    for (const ox of [-16, 0, 16]) {
      ctx.fillStyle = '#f39c12';
      ctx.strokeStyle = '#7e5109';
      ctx.lineWidth = 2.5;
      roundRectPath(ctx, ox - 7, -56, 14, 56, 4);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(-24, -34, 48, 12);
  } else if (fc.id === 'ertijiao') {
    // 二踢脚：高挑双节红金炮管
    ctx.fillStyle = '#e67e22';
    ctx.strokeStyle = '#6e2c00';
    ctx.lineWidth = 3;
    roundRectPath(ctx, -16, -86, 32, 86, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f9e79f';
    ctx.fillRect(-16, -50, 32, 10);
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(-16, -74, 32, 14);
  } else if (fc.id === 'leiwang') {
    // 雷王：粗壮大红炮 + 金边
    ctx.fillStyle = '#d32f2f';
    ctx.strokeStyle = '#5c0000';
    ctx.lineWidth = 3.5;
    roundRectPath(ctx, -24, -84, 48, 84, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd54f';
    ctx.fillRect(-24, -68, 48, 10);
    ctx.fillRect(-24, -22, 48, 10);
  } else if (fc.id === 'yulei') {
    // 大鱼雷：胖墩巨型炮弹造型
    ctx.fillStyle = '#b71c1c';
    ctx.strokeStyle = '#4a0000';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, -48, 34, 50, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffca28';
    ctx.fillRect(-32, -56, 64, 16);
  } else if (fc.id === 'dadihong') {
    // 大地红：圆盘万响红炮盘
    ctx.fillStyle = '#c62828';
    ctx.strokeStyle = '#5c0000';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, -20, 62, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#ffd54f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, -20, 40, 16, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -20, 18, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // 窜天大火箭：红金火箭体 + 尾翼 + 尖锥头
    ctx.fillStyle = '#ffd54f';
    ctx.strokeStyle = '#5d1900';
    ctx.lineWidth = 3;
    // 左右尾翼
    ctx.beginPath();
    ctx.moveTo(-22, -26);
    ctx.lineTo(-46, 4);
    ctx.lineTo(-22, 0);
    ctx.closePath();
    ctx.moveTo(22, -26);
    ctx.lineTo(46, 4);
    ctx.lineTo(22, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 箭身
    ctx.fillStyle = '#ff3d00';
    roundRectPath(ctx, -22, -104, 44, 102, 8);
    ctx.fill();
    ctx.stroke();
    // 箭身金条与舷窗
    ctx.fillStyle = '#fff176';
    ctx.fillRect(-22, -40, 44, 14);
    ctx.fillStyle = '#e1f5fe';
    ctx.beginPath();
    ctx.arc(0, -68, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // 尖头
    ctx.fillStyle = '#ffca28';
    ctx.beginPath();
    ctx.moveTo(-24, -104);
    ctx.lineTo(0, -144);
    ctx.lineTo(24, -104);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 引信与火星
  const fuseStartY = fc.id === 'rocket' ? -18 : (fc.id === 'dadihong' ? -36 : -78);
  const fx = 20 - st.fuseProgress * 12;
  const fy = fuseStartY - 26 + st.fuseProgress * 18;
  ctx.strokeStyle = '#d7ccc8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, fuseStartY);
  ctx.quadraticCurveTo(18, fuseStartY - 12, fx, fy);
  ctx.stroke();
  if (st.phase === 'fuse') {
    drawSparkStar(ctx, fx, fy, 14 + Math.sin(st.totalTime * 42) * 4);
  }
  ctx.restore();
}

function drawSparkStar(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#fff59d';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.35;
    const a = (i * Math.PI) / 4;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff6d00';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---------------- 第一人称点香手势 ----------------
function drawIncenseHand(ctx, st, ui, cx, gy) {
  const dragging = ui.dragIncense && ui.dragIncense.active;
  let tipX, tipY;
  if (dragging) {
    tipX = ui.dragIncense.x;
    tipY = ui.dragIncense.y;
  } else if (st.phase === 'fuse') {
    // 点燃后手迅速退到右下角躲远
    const retreat = Math.min(1, st.phaseTime / 0.25);
    tipX = 565 + retreat * 110;
    tipY = 900 + retreat * 90;
  } else {
    tipX = 540 + Math.sin(st.totalTime * 2.2) * 6;
    tipY = 895 + Math.cos(st.totalTime * 2.2) * 5;
  }

  ctx.save();
  // 细红香棒
  ctx.strokeStyle = '#795548';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(tipX + 115, tipY + 86);
  ctx.stroke();

  // 发光红香头
  const glow = ctx.createRadialGradient(tipX, tipY, 2, tipX, tipY, 22);
  glow.addColorStop(0, '#fff59d');
  glow.addColorStop(0.4, '#ff5722');
  glow.addColorStop(1, 'rgba(255, 87, 34, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(tipX, tipY, 22, 0, Math.PI * 2);
  ctx.fill();

  // 第一人称手掌（暖肤色 + 红色新年棉袄袖口）
  ctx.fillStyle = '#f5cba7';
  ctx.strokeStyle = '#8d5524';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(tipX + 122, tipY + 94, 38, 28, 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#c62828';
  ctx.beginPath();
  ctx.ellipse(tipX + 165, tipY + 132, 48, 36, 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffd54f';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
}

// ---------------- 警察抓捕彩蛋演出 ----------------
function drawPoliceScene(ctx, st, fc, cx, gy, fontDisplay, fontBody) {
  const pol = st.police;
  const px = cx + pol.officerX;
  const py = gy - 8;

  ctx.save();
  ctx.translate(px, py);

  // 卡通警察叔叔（蓝制服 + 大檐帽 + 口哨）
  // 腿
  ctx.fillStyle = '#1a237e';
  ctx.fillRect(-26, -68, 20, 68);
  ctx.fillRect(6, -68, 20, 68);
  // 制服上衣
  ctx.fillStyle = '#1976d2';
  roundRectPath(ctx, -38, -158, 76, 94, 16);
  ctx.fill();
  ctx.strokeStyle = '#0d47a1';
  ctx.lineWidth = 3.5;
  ctx.stroke();
  // 金色警徽与腰带
  ctx.fillStyle = '#ffd54f';
  ctx.fillRect(-38, -82, 76, 12);
  ctx.beginPath();
  ctx.arc(16, -130, 8, 0, Math.PI * 2);
  ctx.fill();

  // 头
  ctx.fillStyle = '#f5cba7';
  ctx.beginPath();
  ctx.arc(0, -192, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8d5524';
  ctx.lineWidth = 3;
  ctx.stroke();
  // 眼睛与严肃眉毛
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath();
  ctx.arc(-12, -194, 4, 0, Math.PI * 2);
  ctx.arc(10, -194, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1a1a1a';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-20, -206);
  ctx.lineTo(-6, -202);
  ctx.moveTo(18, -206);
  ctx.lineTo(4, -202);
  ctx.stroke();
  // 口哨
  ctx.fillStyle = '#cfd8dc';
  ctx.fillRect(-24, -180, 18, 8);

  // 警察大檐帽
  ctx.fillStyle = '#0d47a1';
  roundRectPath(ctx, -40, -238, 80, 26, 10);
  ctx.fill();
  ctx.fillStyle = '#111111';
  ctx.fillRect(-44, -216, 88, 8);
  ctx.fillStyle = '#ffd54f';
  ctx.beginPath();
  ctx.arc(0, -225, 8, 0, Math.PI * 2);
  ctx.fill();

  // 如果已经抱走鞭炮，画在警察怀里
  if (pol.carriedAway) {
    drawFirecrackerGraphic(ctx, fc, -42, -94, st, 0.72, false);
  }
  ctx.restore();

  // 贴「已缴获」红封条
  if (pol.sealed && !pol.carriedAway) {
    ctx.save();
    ctx.translate(cx, gy - 72);
    ctx.rotate(-0.18);
    ctx.fillStyle = '#d50000';
    roundRectPath(ctx, -76, -26, 152, 52, 8);
    ctx.fill();
    ctx.strokeStyle = '#ffd54f';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 30px ' + fontDisplay;
    drawGlyphCenteredText(ctx, '已缴获', 0, 0);
    ctx.restore();
  }

  // 警察大喊气泡
  if (!pol.showNotice) {
    ctx.save();
    const bx = Math.min(W - 210, Math.max(195, px - 95));
    const by = gy - 355;
    ctx.fillStyle = '#ffffff';
    roundRectPath(ctx, bx - 175, by - 36, 350, 72, 20);
    ctx.fill();
    ctx.strokeStyle = '#1565c0';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#c62828';
    ctx.font = '700 28px ' + fontDisplay;
    drawGlyphCenteredText(ctx, '禁燃区不许放！全部没收！', bx, by);
    ctx.restore();
  }
}

// ---------------- 粒子、冲击波、糊屏 ----------------
function drawRings(ctx, st, cx, gy) {
  for (const ring of st.rings) {
    const a = Math.max(0, ring.life / ring.maxLife);
    ctx.save();
    ctx.strokeStyle = ring.color;
    ctx.globalAlpha = a * 0.85;
    ctx.lineWidth = ring.width * a;
    ctx.beginPath();
    ctx.arc(cx + ring.x, gy + ring.y, ring.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawParticles(ctx, st, cx, gy) {
  for (const pt of st.particles) {
    const ratio = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.translate(cx + pt.x, gy + pt.y);
    ctx.rotate(pt.rot);
    ctx.globalAlpha = pt.alpha * Math.min(1, ratio * 1.4);
    ctx.fillStyle = pt.color;

    if (pt.kind === 'smoke') {
      ctx.beginPath();
      ctx.arc(0, 0, pt.size * (1.4 - ratio * 0.4), 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.kind === 'paper') {
      ctx.fillRect(-pt.size * 0.6, -pt.size * 0.35, pt.size * 1.2, pt.size * 0.7);
    } else if (pt.kind === 'leaf') {
      ctx.beginPath();
      ctx.ellipse(0, 0, pt.size, pt.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.kind === 'flower') {
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * pt.size * 0.5, Math.sin(a) * pt.size * 0.5, pt.size * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawScreenSplatters(ctx, splatters) {
  for (const sp of splatters) {
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.globalAlpha = sp.alpha;
    if (sp.kind === 'mud') {
      ctx.fillStyle = '#5d4037';
      ctx.beginPath();
      ctx.arc(0, 0, sp.r, 0, Math.PI * 2);
      ctx.fill();
      // 不规则飞溅小点与下滑泪滴
      ctx.beginPath();
      ctx.ellipse(0, sp.r * 0.85, sp.r * 0.32, sp.r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3e2723';
      ctx.beginPath();
      ctx.arc(-sp.r * 0.3, -sp.r * 0.2, sp.r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(225, 245, 254, 0.85)';
      ctx.beginPath();
      ctx.ellipse(0, 0, sp.r * 0.75, sp.r * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-sp.r * 0.22, -sp.r * 0.35, sp.r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// ---------------- 横幅与彩蛋卡片 ----------------
function drawSpaceBanner(ctx, text, altitude, alpha, fontDisplay, fontBody) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(11, 22, 54, 0.86)';
  roundRectPath(ctx, 84, 240, 552, 116, 22);
  ctx.fill();
  ctx.strokeStyle = '#ffd54f';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  ctx.fillStyle = '#ffd54f';
  ctx.font = '700 40px ' + fontDisplay;
  drawGlyphCenteredText(ctx, text, W / 2, 282);

  ctx.fillStyle = '#81d4fa';
  ctx.font = '700 22px ' + fontBody;
  drawGlyphCenteredText(ctx, `当前高度 · ${altitude} km · 外太空失重翻滚中`, W / 2, 328);
  ctx.restore();
}

function drawCivilNoticeCard(ctx, fontDisplay, fontBody) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 28, 0.56)';
  ctx.fillRect(0, 0, W, LAYOUT.stageBottom);

  // 提示单卡片
  ctx.fillStyle = '#fffdf5';
  roundRectPath(ctx, 76, 330, 568, 512, 26);
  ctx.fill();
  ctx.strokeStyle = '#1565c0';
  ctx.lineWidth = 5;
  ctx.stroke();

  // 蓝色抬头
  ctx.fillStyle = '#1565c0';
  roundRectPath(ctx, 76, 330, 568, 94, 26);
  ctx.fill();
  ctx.fillRect(76, 390, 568, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 36px ' + fontDisplay;
  drawGlyphCenteredText(ctx, '《春节文明提示单》', W / 2, 378);

  // 红色印章
  ctx.save();
  ctx.translate(544, 520);
  ctx.rotate(-0.22);
  ctx.strokeStyle = 'rgba(213, 0, 0, 0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 48, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(213, 0, 0, 0.88)';
  ctx.font = '700 24px ' + fontDisplay;
  drawGlyphCenteredText(ctx, '已缴获', 0, 0);
  ctx.restore();

  // 文案
  ctx.fillStyle = '#263238';
  ctx.font = '700 28px ' + fontBody;
  drawWrappedText(ctx, '热闹市区属于禁燃禁放区，你的鞭炮已被警察叔叔当场没收！', W / 2, 505, 450, 42);

  ctx.fillStyle = '#546e7a';
  ctx.font = '700 24px ' + fontBody;
  drawWrappedText(ctx, '想过瘾的话，换个空旷场景随便炸～', W / 2, 628, 450, 36);

  // 「换个地方放」按钮
  const btn = LAYOUT.noticeBtn;
  const bg = ctx.createLinearGradient(btn.x, btn.y, btn.x, btn.y + btn.h);
  bg.addColorStop(0, '#ff7043');
  bg.addColorStop(1, '#d84315');
  ctx.fillStyle = bg;
  roundRectPath(ctx, btn.x, btn.y, btn.w, btn.h, btn.r);
  ctx.fill();
  ctx.strokeStyle = '#ffe082';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 30px ' + fontDisplay;
  drawGlyphCenteredText(ctx, '换个地方放', btn.x + btn.w / 2, btn.y + btn.h / 2);
  ctx.restore();
}

function drawQuipBanner(ctx, text, isSafetyTip, fontDisplay, fontBody) {
  ctx.save();
  const y = 240;
  ctx.fillStyle = isSafetyTip ? 'rgba(255, 248, 225, 0.94)' : 'rgba(56, 14, 14, 0.86)';
  roundRectPath(ctx, 64, y, 592, 86, 20);
  ctx.fill();
  ctx.strokeStyle = isSafetyTip ? '#f57c00' : '#ffd54f';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = isSafetyTip ? '#bf360c' : '#fff8e1';
  ctx.font = isSafetyTip ? ('700 24px ' + fontBody) : ('700 30px ' + fontDisplay);
  drawWrappedText(ctx, text, W / 2, y + 43, 540, 32);
  ctx.restore();
}

// ---------------- 顶部极简 HUD ----------------
function drawTopHud(ctx, sc, fc, muted, fontDisplay, fontBody) {
  // 左上角标题小牌
  ctx.save();
  const plaque = ctx.createLinearGradient(28, 46, 28, 108);
  plaque.addColorStop(0, '#c62828');
  plaque.addColorStop(1, '#8e0000');
  ctx.fillStyle = plaque;
  roundRectPath(ctx, 28, 46, 244, 62, 18);
  ctx.fill();
  ctx.strokeStyle = '#ffd54f';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#fff8e1';
  ctx.font = '700 34px ' + fontDisplay;
  drawGlyphCenteredText(ctx, '点鞭炮解压', 150, 77);

  // 右上角静音按钮
  const mb = LAYOUT.muteBtn;
  ctx.fillStyle = 'rgba(42, 12, 12, 0.72)';
  ctx.beginPath();
  ctx.arc(mb.cx, mb.cy, mb.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffd54f';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // 喇叭图标
  ctx.fillStyle = '#fff8e1';
  ctx.beginPath();
  ctx.moveTo(mb.cx - 13, mb.cy - 6);
  ctx.lineTo(mb.cx - 5, mb.cy - 6);
  ctx.lineTo(mb.cx + 4, mb.cy - 14);
  ctx.lineTo(mb.cx + 4, mb.cy + 14);
  ctx.lineTo(mb.cx - 5, mb.cy + 6);
  ctx.lineTo(mb.cx - 13, mb.cy + 6);
  ctx.closePath();
  ctx.fill();
  if (muted) {
    ctx.strokeStyle = '#ff5252';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(mb.cx + 9, mb.cy - 8);
    ctx.lineTo(mb.cx + 19, mb.cy + 8);
    ctx.moveTo(mb.cx + 19, mb.cy - 8);
    ctx.lineTo(mb.cx + 9, mb.cy + 8);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#ffd54f';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(mb.cx + 6, mb.cy, 8, -0.7, 0.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(mb.cx + 6, mb.cy, 14, -0.7, 0.7);
    ctx.stroke();
  }

  // 正下方当前组合小胶囊
  const pillY = 128;
  ctx.fillStyle = 'rgba(38, 11, 11, 0.74)';
  roundRectPath(ctx, 130, pillY, 460, 48, 24);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 213, 79, 0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#ffd54f';
  ctx.font = '700 22px ' + fontBody;
  const comboText = `${fc.badge} ${fc.name} · ${sc.name}`;
  drawGlyphCenteredText(ctx, comboText, W / 2, pillY + 24);
  ctx.restore();
}

// ---------------- 底部控制坞 ----------------
function drawBottomDock(ctx, st, sc, fc, ui, fontDisplay, fontBody) {
  const dk = LAYOUT.dock;
  ctx.save();

  // 暖暗红木纹底托
  const dg = ctx.createLinearGradient(0, dk.y, 0, dk.y + dk.h);
  dg.addColorStop(0, '#4e1515');
  dg.addColorStop(1, '#2b0909');
  ctx.fillStyle = dg;
  roundRectPath(ctx, dk.x, dk.y, dk.w, dk.h, dk.r);
  ctx.fill();
  ctx.strokeStyle = '#d49a3a';
  ctx.lineWidth = 3;
  ctx.stroke();

  // 第一行：场景选择条
  drawStrip(ctx, LAYOUT.sceneStrip, SCENES, st.sceneId, ui.sceneScroll, 'scene', fontBody);

  // 第二行：鞭炮选择条
  drawStrip(ctx, LAYOUT.fcStrip, FIRECRACKERS, st.firecrackerId, ui.fcScroll, 'fc', fontBody);

  // 最底部大按钮
  const btn = LAYOUT.actionBtn;
  const busy = st.phase === 'fuse' || st.phase === 'boom';
  const btnGrad = ctx.createLinearGradient(btn.x, btn.y, btn.x, btn.y + btn.h);
  if (busy) {
    btnGrad.addColorStop(0, '#784239');
    btnGrad.addColorStop(1, '#4e2721');
  } else if (st.phase === 'aftermath') {
    btnGrad.addColorStop(0, '#ffa726');
    btnGrad.addColorStop(1, '#e65100');
  } else {
    btnGrad.addColorStop(0, '#ff5252');
    btnGrad.addColorStop(1, '#b71c1c');
  }
  ctx.fillStyle = btnGrad;
  roundRectPath(ctx, btn.x, btn.y, btn.w, btn.h, btn.r);
  ctx.fill();
  ctx.strokeStyle = busy ? 'rgba(255,213,79,0.4)' : '#ffe082';
  ctx.lineWidth = 4;
  ctx.stroke();

  let label = '点燃！';
  if (st.phase === 'fuse') label = '引信滋滋…';
  else if (st.phase === 'boom') label = st.police.active ? '警察来了…' : '爆炸中…';
  else if (st.phase === 'aftermath') label = '再来一发';

  ctx.fillStyle = busy ? '#ffd5b8' : '#fffdf0';
  ctx.font = '700 44px ' + fontDisplay;
  drawGlyphCenteredText(ctx, label, btn.x + btn.w / 2, btn.y + btn.h / 2);

  // 底部极短操作提示
  ctx.fillStyle = 'rgba(255, 224, 178, 0.72)';
  ctx.font = '700 18px ' + fontBody;
  const tip = ui.isDetail ? '左右拖动切换场景和鞭炮 · 也可拖香头点火' : '点选场景与鞭炮 · 随时点燃解压';
  drawGlyphCenteredText(ctx, tip, W / 2, btn.y + btn.h + 28);

  ctx.restore();
}

function drawStrip(ctx, strip, items, activeId, scrollX, kind, fontBody) {
  ctx.save();
  ctx.beginPath();
  roundRectPath(ctx, strip.x, strip.y, strip.w, strip.h, 16);
  ctx.clip();

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const x = strip.x + 6 + i * (strip.cardW + strip.gap) - scrollX;
    const y = strip.y + 4;
    if (x + strip.cardW < strip.x - 10 || x > strip.x + strip.w + 10) continue;

    const active = item.id === activeId;
    ctx.fillStyle = active ? '#7a1f1f' : 'rgba(255, 248, 225, 0.08)';
    roundRectPath(ctx, x, y, strip.cardW, strip.cardH, 16);
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd54f' : 'rgba(255, 213, 79, 0.25)';
    ctx.lineWidth = active ? 3.5 : 1.5;
    ctx.stroke();

    const cx = x + strip.cardW / 2;
    if (kind === 'scene') {
      drawSceneMiniIcon(ctx, item.id, cx, y + 36);
      ctx.fillStyle = active ? '#fff8e1' : '#e6ccb2';
      ctx.font = '700 21px ' + fontBody;
      drawGlyphCenteredText(ctx, item.short, cx, y + 76);

      if (item.easterEgg) {
        ctx.fillStyle = '#ffca28';
        roundRectPath(ctx, x + strip.cardW - 32, y + 5, 26, 22, 7);
        ctx.fill();
        ctx.fillStyle = '#4e0d0d';
        ctx.font = '700 15px ' + fontBody;
        drawGlyphCenteredText(ctx, '彩', x + strip.cardW - 19, y + 16);
      }
    } else {
      drawFirecrackerMiniIcon(ctx, item, cx, y + 34);
      ctx.fillStyle = active ? '#fff8e1' : '#e6ccb2';
      ctx.font = '700 21px ' + fontBody;
      drawGlyphCenteredText(ctx, item.short, cx, y + 74);

      // 底部威力进度条
      const barW = strip.cardW - 24;
      const bx = x + 12;
      const by = y + 94;
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      roundRectPath(ctx, bx, by, barW, 8, 4);
      ctx.fill();
      ctx.fillStyle = item.color;
      roundRectPath(ctx, bx, by, Math.max(10, barW * (item.flames / 8)), 8, 4);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawSceneMiniIcon(ctx, id, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  if (id === 'basin') {
    ctx.fillStyle = '#e53935';
    ctx.beginPath();
    ctx.arc(0, 8, 22, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff8e1';
    ctx.fillRect(-24, 6, 48, 5);
  } else if (id === 'cabbage') {
    ctx.fillStyle = '#66bb6a';
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8f5e9';
    ctx.beginPath();
    ctx.ellipse(0, 2, 10, 15, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'water') {
    ctx.fillStyle = '#3949ab';
    roundRectPath(ctx, -18, -14, 36, 30, 10);
    ctx.fill();
    ctx.fillStyle = '#4fc3f7';
    ctx.beginPath();
    ctx.ellipse(0, -12, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'cowdung') {
    ctx.fillStyle = '#6d4c41';
    ctx.beginPath();
    ctx.ellipse(0, 8, 22, 9, 0, 0, Math.PI * 2);
    ctx.ellipse(0, -2, 15, 7, 0, 0, Math.PI * 2);
    ctx.ellipse(0, -10, 8, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'bucket') {
    ctx.fillStyle = '#90a4ae';
    ctx.beginPath();
    ctx.moveTo(-16, -14);
    ctx.lineTo(-12, 16);
    ctx.lineTo(12, 16);
    ctx.lineTo(16, -14);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'snow') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 8, 13, 0, Math.PI * 2);
    ctx.arc(0, -9, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e53935';
    ctx.fillRect(-10, -2, 20, 4);
  } else if (id === 'downtown') {
    ctx.fillStyle = '#5c6bc0';
    ctx.fillRect(-18, -14, 14, 30);
    ctx.fillRect(-2, -20, 18, 36);
    ctx.fillStyle = '#ff5252';
    ctx.beginPath();
    ctx.arc(14, -10, 6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#607d8b';
    ctx.beginPath();
    ctx.ellipse(0, 4, 22, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#cfd8dc';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

function drawFirecrackerMiniIcon(ctx, fc, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  if (fc.id === 'rocket') {
    ctx.fillStyle = '#ff5722';
    roundRectPath(ctx, -8, -12, 16, 28, 4);
    ctx.fill();
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath();
    ctx.moveTo(-10, -12);
    ctx.lineTo(0, -26);
    ctx.lineTo(10, -12);
    ctx.closePath();
    ctx.fill();
  } else if (fc.id === 'dadihong') {
    ctx.fillStyle = '#d32f2f';
    ctx.beginPath();
    ctx.ellipse(0, 4, 22, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd54f';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (fc.id === 'shuai') {
    ctx.fillStyle = '#f5b041';
    ctx.beginPath();
    ctx.arc(0, 2, 12, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const w = 10 + fc.flames * 2;
    const h = 24 + fc.flames * 2.2;
    ctx.fillStyle = fc.color;
    roundRectPath(ctx, -w / 2, -h / 2 + 4, w, h, 4);
    ctx.fill();
    ctx.fillStyle = fc.accent;
    ctx.fillRect(-w / 2, -2, w, 6);
  }
  ctx.restore();
}
