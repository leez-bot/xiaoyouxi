#!/usr/bin/env python3
"""离线合成「这个红包我不收」的音效，并转成包内 MP3。

平台不允许运行时合成音频，这里只在制作期生成文件：44.1 kHz，单声道 80 kbps。
背景音乐另行转码为立体声 128 kbps。

用法：python3 tools/song-hong-bao/build_audio.py [bgm.mp3]
依赖：numpy、ffmpeg
"""

import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

SR = 44100
OUT = Path(__file__).resolve().parents[2] / 'song-hong-bao' / 'audio'
rng = np.random.default_rng(7)


def t(sec):
    return np.arange(int(SR * sec)) / SR


def env(n, attack=0.004, decay=0.12):
    x = np.arange(n) / SR
    a = np.clip(x / attack, 0, 1)
    return a * np.exp(-x / decay)


def tone(freq, sec, decay=0.2, partials=((1, 1.0),)):
    x = t(sec)
    y = sum(amp * np.sin(2 * np.pi * freq * k * x) for k, amp in partials)
    return y * env(len(x), decay=decay)


def noise(sec):
    return rng.uniform(-1, 1, int(SR * sec))


def lowpass(x, cutoff):
    a = np.exp(-2 * np.pi * cutoff / SR)
    y = np.zeros_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc = (1 - a) * v + a * acc
        y[i] = acc
    return y


def bandpass(x, lo, hi):
    return lowpass(x, hi) - lowpass(x, lo)


def mix(*parts):
    n = max(int(start * SR) + len(p) for start, p in parts)
    out = np.zeros(n)
    for start, p in parts:
        s = int(start * SR)
        end = min(n, s + len(p))
        out[s:end] += p[:end - s]
    return out


def pad(x, sec):
    return np.concatenate([x, np.zeros(int(SR * sec))])


def slap():
    n = noise(0.09)
    body = bandpass(n, 700, 2600) * env(len(n), 0.001, 0.025) * 2.4
    thump = tone(130, 0.12, 0.05) * 0.9
    return mix((0, body), (0, thump))


def coin(freq, sec=0.35):
    return tone(freq, sec, 0.12, ((1, 1.0), (2.76, 0.35), (5.4, 0.12)))


SOUNDS = {
    'push': lambda: pad(slap(), 0.05),
    'perfect': lambda: mix((0, slap()), (0.02, tone(1318, 0.5, 0.18, ((1, 0.6), (1.5, 0.35), (2, 0.2))))),
    'whiff': lambda: bandpass(noise(0.26), 300, 1400) * np.sin(np.linspace(0, np.pi, int(SR * 0.26))) * 1.3,
    'raise': lambda: mix((0, coin(1568)), (0.07, coin(2093)), (0.14, coin(2637, 0.5))),
    'take': lambda: mix(
        (0, bandpass(noise(0.18), 500, 3000) * np.linspace(1, 0, int(SR * 0.18)) * 0.8),
        (0.12, coin(2349)), (0.18, coin(2793)), (0.25, coin(3136, 0.5))),
    'heart': lambda: np.sin(2 * np.pi * np.cumsum(np.linspace(620, 360, int(SR * 0.16))) / SR) * env(int(SR * 0.16), 0.003, 0.08) * 0.7,
    'tell': lambda: tone(980, 0.12, 0.03, ((1, 1.0), (2.1, 0.4))) * 0.9,
    'fail': lambda: mix((0, tone(392, 0.25, 0.12, ((1, 1), (2, .4), (3, .2)))),
                        (0.22, tone(349, 0.25, 0.12, ((1, 1), (2, .4), (3, .2)))),
                        (0.44, tone(311, 0.6, 0.25, ((1, 1), (2, .4), (3, .2))))) * 0.6,
    'firecracker': lambda: mix(*[(float(s), bandpass(noise(0.05), 400, 5000) * env(int(SR * 0.05), 0.0005, 0.012) * rng.uniform(1.4, 2.4))
                                 for s in np.sort(rng.uniform(0, 1.1, 22))]),
    'gong': lambda: tone(110, 1.6, 0.7, ((1, 1.0), (1.48, 0.5), (2.03, 0.35), (2.97, 0.2), (4.1, 0.1))) * 0.8,
    'phone': lambda: mix(*[(i * 0.06 + (0.5 if i >= 6 else 0), tone(1320 if i % 2 else 1760, 0.06, 0.05) * 0.6) for i in range(12)]),
    'grab': lambda: mix((0, bandpass(noise(0.16), 200, 900) * env(int(SR * 0.16), 0.01, 0.05) * 1.8), (0.03, tone(90, 0.15, 0.06))),
    'cheer': lambda: mix((0, coin(1046, 0.6)), (0.1, coin(1318, 0.6)), (0.2, coin(1568, 0.6)), (0.3, coin(2093, 0.9))),
}


def write_wav(path, y):
    y = y / max(1e-6, np.abs(y).max()) * 0.89
    data = (y * 32767).astype(np.int16)
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data.tobytes())


def to_mp3(src, dst, stereo=False):
    args = ['ffmpeg', '-y', '-loglevel', 'error', '-i', str(src), '-ar', str(SR)]
    args += ['-ac', '2', '-b:a', '128k'] if stereo else ['-ac', '1', '-b:a', '80k']
    subprocess.run(args + [str(dst)], check=True)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for name, make in SOUNDS.items():
            wav = Path(tmp) / f'{name}.wav'
            write_wav(wav, make())
            to_mp3(wav, OUT / f'{name}.mp3')
            print(name, (OUT / f'{name}.mp3').stat().st_size, 'B')
    if len(sys.argv) > 1:
        to_mp3(sys.argv[1], OUT / 'bgm.mp3', stereo=True)
        print('bgm', (OUT / 'bgm.mp3').stat().st_size, 'B')


if __name__ == '__main__':
    main()
