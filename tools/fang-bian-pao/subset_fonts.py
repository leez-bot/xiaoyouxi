#!/usr/bin/env python3
"""Subset Noto Sans SC Bold and ZCOOL KuaiLe for fang-bian-pao."""
import os
import re
import shutil
import sys
from pathlib import Path
from fontTools.subset import Subsetter, Options
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
GAME_DIR = ROOT / "fang-bian-pao"
OUT_DIR = GAME_DIR / "fonts"
SHB_FONTS_LICENSE = ROOT / "song-hong-bao" / "fonts"

EXTRA = (
    "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
    ".,!?·—…「」《》：；（）()/+-×=%~¥！？，。、"
    "点鞭炮解压燃放场景点燃再来一发换个地方放引信滋滋爆炸中"
    "铁盆白菜水缸牛粪铁桶雪人市区井盖彩"
)


def collect_text():
    chars = set(EXTRA)
    for p in list(GAME_DIR.glob("*.js")) + list((GAME_DIR / "scenes").glob("*.js")) + [GAME_DIR / "index.html"]:
        if not p.exists():
            continue
        if p.name == "douyin-interact-bridge-sdk.js":
            continue
        s = p.read_text(encoding="utf-8")
        # strip single-line comments? safer to include all non-ASCII + ASCII printable
        for ch in s:
            if ord(ch) >= 32:
                chars.add(ch)
    return "".join(sorted(chars))


def make_subset(font_path, text, out_path, weight=None):
    font = TTFont(str(font_path))
    if weight is not None and "fvar" in font:
        from fontTools.varLib.instancer import instantiateVariableFont
        font = instantiateVariableFont(font, {"wght": weight})
    opts = Options()
    opts.layout_features = ["*"]
    opts.hinting = True
    subsetter = Subsetter(options=opts)
    subsetter.populate(text=text)
    subsetter.subset(font)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    font.save(str(out_path))
    print(f"wrote {out_path.name}: {out_path.stat().st_size / 1024:.1f} KB ({len(text)} chars)")


def main():
    noto_path = sys.argv[1] if len(sys.argv) > 1 else "/workspace/shb-fonts/NotoSansSC.ttf"
    kuaile_path = sys.argv[2] if len(sys.argv) > 2 else "/workspace/shb-fonts/ZCOOLKuaiLe-Regular.ttf"
    text = collect_text()
    make_subset(noto_path, text, OUT_DIR / "NotoSansSC-Bold-Subset.ttf", weight=700)
    make_subset(kuaile_path, text, OUT_DIR / "ZCOOLKuaiLe-Subset.ttf")
    for lic in ("OFL-NotoSansSC.txt", "OFL-ZCOOLKuaiLe.txt"):
        src = SHB_FONTS_LICENSE / lic
        if src.exists():
            shutil.copy2(src, OUT_DIR / lic)


if __name__ == "__main__":
    main()
