#!/usr/bin/env python3
"""把 AI 原图切成「这个红包我不收」的贴图。

原图都是纯奶油色底。从画面边缘做连通填充去底，再按目标高度缩放导出 PNG。
背景图按 720x1560 铺满裁切，导出 JPG。

用法：
  python3 tools/song-hong-bao/build_assets.py <原图目录>
  python3 tools/song-hong-bao/build_assets.py
不传目录时，依次找环境变量 SONG_HONG_BAO_SOURCE、仓库内 tools/song-hong-bao/source/。
依赖：pillow numpy scipy
"""

import os
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

OUT = Path(__file__).resolve().parents[2] / 'song-hong-bao' / 'assets'
W, H = 720, 1560

RELATIVES = ['dabo', 'bomu', 'gugu', 'gufu', 'jiujiu', 'jiuma', 'dayi', 'yifu',
             'yeye', 'nainai', 'waigong', 'waipo']
MOM_POSES = ['watch', 'chat', 'like', 'collect']


def cutout(img, tol=34.0, shadow=True):
    rgb = np.asarray(img.convert('RGB')).astype(np.float32)
    h, w, _ = rgb.shape
    border = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
    bg = np.median(border, axis=0)
    dist = np.sqrt(((rgb - bg) ** 2).sum(axis=2))
    near = dist < tol
    labels, _ = ndimage.label(near)
    edge_labels = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    edge_labels = edge_labels[edge_labels > 0]
    background = np.isin(labels, edge_labels)
    soft = (dist < tol * 1.9) & ndimage.binary_dilation(background, iterations=3)
    background |= soft
    # 脚下的网点地影和底色差得多，只在画面底部放宽阈值，鞋子颜色够深不会被吃掉
    band = np.zeros_like(near)
    if shadow:
        band[int(h * 0.82):] = True
    shadow_near = (dist < tol * 3.2) & band
    labels, _ = ndimage.label(shadow_near | background)
    keep = np.unique(labels[background])
    background = np.isin(labels, keep[keep > 0])
    alpha = (~background).astype(np.float32)
    alpha = ndimage.binary_opening(alpha > 0.5, iterations=1).astype(np.float32)
    a_img = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
    a = np.asarray(a_img).astype(np.float32) / 255.0
    # 半透明边缘去掉奶油色溢色
    safe = np.maximum(a, 0.05)[..., None]
    fixed = (rgb - (1.0 - safe) * bg) / safe
    out = np.where(a[..., None] < 0.999, np.clip(fixed, 0, 255), rgb)
    rgba = np.dstack([out, a * 255]).astype(np.uint8)
    return Image.fromarray(rgba, 'RGBA')


def trim(img, pad=6):
    box = img.getchannel('A').point(lambda v: 255 if v > 16 else 0).getbbox()
    if not box:
        return img
    l, t, r, b = box
    return img.crop((max(0, l - pad), max(0, t - pad), min(img.width, r + pad), min(img.height, b + pad)))


def fit_height(img, height):
    if img.height <= height:
        return img
    return img.resize((round(img.width * height / img.height), height), Image.LANCZOS)


def save_png(img, name):
    img.save(OUT / name, optimize=True)
    print(name, img.size, (OUT / name).stat().st_size // 1024, 'KB')


def cover(img):
    s = max(W / img.width, H / img.height)
    big = img.resize((round(img.width * s), round(img.height * s)), Image.LANCZOS)
    l = (big.width - W) // 2
    t = (big.height - H) // 2
    return big.crop((l, t, l + W, t + H)).convert('RGB')


def main(src):
    OUT.mkdir(parents=True, exist_ok=True)
    for key in RELATIVES:
        save_png(fit_height(trim(cutout(Image.open(src / f'rel-{key}.jpg'))), 900), f'rel-{key}.png')

    sheet = cutout(Image.open(src / 'receive-07-mom-sheet.jpg'))
    solid = np.asarray(sheet.getchannel('A')) > 16
    labels, count = ndimage.label(solid)
    sizes = ndimage.sum(solid, labels, range(1, count + 1))
    objs = ndimage.find_objects(labels)
    biggest = sorted(np.argsort(sizes)[-4:] + 1, key=lambda k: objs[k - 1][1].start)
    rgba = np.asarray(sheet).copy()
    centers = ndimage.center_of_mass(solid, labels, range(1, count + 1))
    for pose, k in zip(MOM_POSES, biggest):
        ys, xs = objs[k - 1]
        members = [j + 1 for j, (cy, cx) in enumerate(centers) if xs.start <= cx < xs.stop and ys.start <= cy < ys.stop]
        part = rgba.copy()
        part[~np.isin(labels, members), 3] = 0
        crop = Image.fromarray(part, 'RGBA').crop((xs.start, ys.start, xs.stop, ys.stop))
        save_png(fit_height(trim(crop), 640), f'mom-{pose}.png')

    # 第一人称前景贴着画面边缘，不裁边，开合两帧保持对齐
    save_png(fit_height(cutout(Image.open(src / 'fg-hand.jpg'), shadow=False), 1000), 'hand-push.png')
    save_png(fit_height(cutout(Image.open(src / 'fg-pocket-closed.jpg'), shadow=False), 1000), 'pocket-closed.png')
    save_png(fit_height(cutout(Image.open(src / 'fg-pocket-open.jpg'), shadow=False), 1000), 'pocket-open.png')

    for key in ['hallway', 'livingroom']:
        cover(Image.open(src / f'bg-{key}.jpg')).save(OUT / f'bg-{key}.jpg', quality=84, optimize=True, progressive=False)
        print(f'bg-{key}.jpg', (OUT / f'bg-{key}.jpg').stat().st_size // 1024, 'KB')


def source_dir():
    if len(sys.argv) > 1:
        return Path(sys.argv[1])
    env = os.environ.get('SONG_HONG_BAO_SOURCE')
    if env:
        return Path(env)
    local = Path(__file__).resolve().parent / 'source'
    if local.is_dir():
        return local
    sys.exit('请指定原图目录：python3 tools/song-hong-bao/build_assets.py <原图目录>\n'
             '也可以把原图放进 tools/song-hong-bao/source/，或设置环境变量 SONG_HONG_BAO_SOURCE。')


if __name__ == '__main__':
    src = source_dir()
    if not src.is_dir():
        sys.exit('原图目录不存在：' + str(src))
    main(src)
