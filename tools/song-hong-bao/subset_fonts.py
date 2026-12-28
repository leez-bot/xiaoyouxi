#!/usr/bin/env python3
"""按游戏源码里实际用到的字裁出两份中文字体（都是 SIL OFL 1.1）。

- 正文：Noto Sans SC（可变字重，实例化到 Bold）
- 标题：站酷快乐体 ZCOOL KuaiLe

用法：python3 tools/song-hong-bao/subset_fonts.py <NotoSansSC[wght].ttf> <ZCOOLKuaiLe-Regular.ttf>
依赖：fonttools
改了台词或界面文字之后要重跑。
"""

import re
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

GAME = Path(__file__).resolve().parents[2] / 'song-hong-bao'
OUT = GAME / 'fonts'
ASCII = ''.join(chr(c) for c in range(0x20, 0x7f))
EXTRA = '¥×·…—“”‘’″！？，。：；、（）《》「」【】～'


def used_chars():
    chars = set(ASCII + EXTRA)
    for path in list(GAME.glob('*.js')) + list(GAME.glob('scenes/*.js')):
        if path.name == 'douyin-interact-bridge-sdk.js':
            continue
        for ch in path.read_text(encoding='utf-8'):
            if ord(ch) > 0x7f and not re.match(r'\s', ch):
                chars.add(ch)
    return ''.join(sorted(chars))


def make(font, text, dst):
    opts = subset.Options()
    opts.layout_features = ['*']
    opts.name_IDs = ['*']
    opts.notdef_outline = True
    sub = subset.Subsetter(opts)
    sub.populate(text=text)
    sub.subset(font)
    font.save(dst)
    print(dst.name, dst.stat().st_size // 1024, 'KB')


def main(noto_path, kuaile_path):
    OUT.mkdir(parents=True, exist_ok=True)
    text = used_chars()
    print(len(text), 'chars')
    noto = instancer.instantiateVariableFont(TTFont(noto_path), {'wght': 700})
    make(noto, text, OUT / 'NotoSansSC-Bold-Subset.ttf')
    make(TTFont(kuaile_path), text, OUT / 'ZCOOLKuaiLe-Subset.ttf')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
