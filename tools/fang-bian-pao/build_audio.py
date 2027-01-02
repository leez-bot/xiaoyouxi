#!/usr/bin/env python3
"""Offline synthesizer for Spring Festival firecracker sound effects (MP3)."""
import math
import os
import subprocess
import tempfile
import wave
import numpy as np

SR = 44100
OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "fang-bian-pao", "audio")
os.makedirs(OUT_DIR, exist_ok=True)
RNG = np.random.default_rng(20270102)


def save_mp3(name, samples, bitrate="96k"):
    samples = np.asarray(samples, dtype=np.float64)
    peak = np.max(np.abs(samples))
    if peak > 1e-6:
        samples = samples / peak * 0.92
    pcm = np.clip(samples * 32767.0, -32768, 32767).astype(np.int16)
    out_path = os.path.join(OUT_DIR, name)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        wav_path = tf.name
    try:
        with wave.open(wav_path, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(SR)
            wf.writeframes(pcm.tobytes())
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", wav_path, "-ar", "44100", "-ac", "1", "-b:a", bitrate, out_path],
            check=True,
        )
    finally:
        if os.path.exists(wav_path):
            os.remove(wav_path)
    print(f"wrote {name} ({len(samples)/SR:.2f}s)")


def lowpass(x, cutoff_hz):
    rc = 1.0 / (2.0 * math.pi * cutoff_hz)
    dt = 1.0 / SR
    alpha = dt / (rc + dt)
    y = np.empty_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc += alpha * (x[i] - acc)
        y[i] = acc
    return y


def highpass(x, cutoff_hz):
    return x - lowpass(x, cutoff_hz)


def make_fuse(dur=1.6):
    n = int(SR * dur)
    t = np.arange(n) / SR
    noise = RNG.standard_normal(n)
    hiss = highpass(noise, 2800) * 0.35
    # random spark crackles
    crackle = np.zeros(n)
    for _ in range(int(dur * 48)):
        pos = int(RNG.integers(0, max(1, n - 400)))
        ln = int(RNG.integers(80, 320))
        env = np.exp(-np.arange(ln) / (ln * 0.25))
        crackle[pos:pos + ln] += RNG.standard_normal(ln) * env * RNG.uniform(0.3, 0.9)
    crackle = highpass(crackle, 1800)
    mod = 0.75 + 0.25 * np.sin(2 * math.pi * 19 * t)
    env = np.minimum(1.0, t / 0.04) * np.minimum(1.0, (dur - t) / 0.06)
    return (hiss + crackle) * mod * env


def make_boom(dur, sub_f0, sub_f1, sub_decay, crack_decay, tail_cutoff, grit=0.5):
    n = int(SR * dur)
    t = np.arange(n) / SR
    # initial transient crack
    crack = RNG.standard_normal(n) * np.exp(-t / crack_decay)
    crack = highpass(crack, 700) * 0.9
    # punchy low-end pitch drop
    phase = 2 * math.pi * (sub_f1 * t + (sub_f0 - sub_f1) * sub_decay * (1 - np.exp(-t / sub_decay)))
    sub = np.sin(phase) * np.exp(-t / (sub_decay * 1.4))
    # rumble tail
    tail = lowpass(RNG.standard_normal(n), tail_cutoff) * np.exp(-t / (dur * 0.32))
    sig = crack * 0.7 + sub * 1.15 + tail * (0.65 + grit * 0.4)
    # soft clip for punch
    sig = np.tanh(sig * (1.4 + grit * 1.2))
    env = np.minimum(1.0, (dur - t) / 0.04)
    return sig * env


def make_multi_pop(dur=2.1):
    n = int(SR * dur)
    sig = np.zeros(n)
    # rapid-fire firecracker string
    t_cur = 0.02
    while t_cur < dur - 0.14:
        pos = int(t_cur * SR)
        ln = int(0.11 * SR)
        t = np.arange(ln) / SR
        p_noise = RNG.standard_normal(ln) * np.exp(-t / RNG.uniform(0.008, 0.022))
        p_body = np.sin(2 * math.pi * RNG.uniform(110, 210) * t) * np.exp(-t / 0.028)
        pop = np.tanh((p_noise * 0.9 + p_body * 0.7) * 1.8) * RNG.uniform(0.55, 1.0)
        end = min(n, pos + ln)
        sig[pos:end] += pop[:end - pos]
        t_cur += RNG.uniform(0.045, 0.095)
    t_all = np.arange(n) / SR
    return sig * np.minimum(1.0, (dur - t_all) / 0.08)


def make_rocket(dur=1.5):
    n = int(SR * dur)
    t = np.arange(n) / SR
    noise = RNG.standard_normal(n)
    whoosh = lowpass(noise, 1800) - lowpass(noise, 260)
    # rising whistle + jet roar
    f = 340 + 1350 * (t / dur) ** 1.35
    phase = 2 * math.pi * np.cumsum(f) / SR
    whistle = np.sin(phase) * 0.35 + np.sin(phase * 1.5) * 0.15
    roar = lowpass(RNG.standard_normal(n), 420) * 0.85
    env = np.minimum(1.0, t / 0.08) * np.exp(-np.maximum(0.0, t - dur * 0.65) / 0.3)
    return np.tanh((whoosh * 0.9 + whistle + roar) * 1.4) * env


def make_clang(heavy=False):
    dur = 1.05 if heavy else 0.65
    n = int(SR * dur)
    t = np.arange(n) / SR
    freqs = [195, 342, 588, 912, 1340, 1890] if heavy else [310, 565, 920, 1480, 2240]
    sig = np.zeros(n)
    for i, f in enumerate(freqs):
        decay = (0.42 if heavy else 0.24) / (1.0 + i * 0.35)
        sig += np.sin(2 * math.pi * f * t + RNG.uniform(0, 6.28)) * np.exp(-t / decay) * (1.0 / (1 + i * 0.4))
    hit = RNG.standard_normal(n) * np.exp(-t / 0.015) * (0.9 if heavy else 0.6)
    return np.tanh((sig * 0.7 + hit) * (1.6 if heavy else 1.2)) * np.minimum(1.0, (dur - t) / 0.05)


def make_splash(dur=1.2):
    n = int(SR * dur)
    t = np.arange(n) / SR
    # initial thud + water burst + droplets
    thud = np.sin(2 * math.pi * 85 * t) * np.exp(-t / 0.09) * 0.8
    burst = lowpass(RNG.standard_normal(n), 2400) * np.exp(-t / 0.28)
    spray = highpass(RNG.standard_normal(n), 1500) * np.exp(-np.maximum(0, t - 0.05) / 0.35) * 0.55
    # bubble bloops
    bloops = np.zeros(n)
    for _ in range(14):
        pos = int(RNG.uniform(0.08, 0.85) * SR)
        ln = int(0.07 * SR)
        tb = np.arange(ln) / SR
        f0 = RNG.uniform(280, 720)
        f1 = f0 * 1.9
        ph = 2 * math.pi * (f0 * tb + 0.5 * (f1 - f0) * tb * tb / 0.07)
        b = np.sin(ph) * np.exp(-tb / 0.025) * 0.35
        end = min(n, pos + ln)
        bloops[pos:end] += b[:end - pos]
    return (thud + burst * 0.85 + spray + bloops) * np.minimum(1.0, (dur - t) / 0.06)


def make_splat(dur=0.85):
    n = int(SR * dur)
    t = np.arange(n) / SR
    # wet squelchy low-mid burst
    f = 220 * np.exp(-t / 0.08) + 55
    ph = 2 * math.pi * np.cumsum(f) / SR
    squelch = np.sin(ph) * np.exp(-t / 0.14) * 0.9
    wet = lowpass(RNG.standard_normal(n), 1200) * np.exp(-t / 0.12) * 0.85
    # second smaller slap for lens hit
    pos2 = int(0.16 * SR)
    ln2 = n - pos2
    t2 = np.arange(ln2) / SR
    slap = np.zeros(n)
    slap[pos2:] = lowpass(RNG.standard_normal(ln2), 900) * np.exp(-t2 / 0.06) * 0.6
    return np.tanh((squelch + wet + slap) * 1.5) * np.minimum(1.0, (dur - t) / 0.05)


def make_crunch(dur=0.75):
    n = int(SR * dur)
    t = np.arange(n) / SR
    # crisp leafy/snowy shatter
    burst = highpass(RNG.standard_normal(n), 900) * np.exp(-t / 0.14) * 0.85
    body = lowpass(RNG.standard_normal(n), 600) * np.exp(-t / 0.09) * 0.7
    crisp = np.zeros(n)
    for _ in range(18):
        pos = int(RNG.uniform(0.0, 0.35) * SR)
        ln = int(0.03 * SR)
        tc = np.arange(ln) / SR
        c = highpass(RNG.standard_normal(ln), 2200) * np.exp(-tc / 0.008) * 0.6
        end = min(n, pos + ln)
        crisp[pos:end] += c[:end - pos]
    return np.tanh((burst + body + crisp) * 1.3) * np.minimum(1.0, (dur - t) / 0.05)


def make_siren(dur=1.9):
    n = int(SR * dur)
    t = np.arange(n) / SR
    # referee/police whistle burst first 0.45s + alternating two-tone siren
    whistle = np.zeros(n)
    w_len = int(0.42 * SR)
    tw = np.arange(w_len) / SR
    wf = 2750 + 180 * np.sin(2 * math.pi * 28 * tw)
    w_ph = 2 * math.pi * np.cumsum(wf) / SR
    whistle[:w_len] = np.sin(w_ph) * np.minimum(1.0, tw / 0.03) * np.minimum(1.0, (0.42 - tw) / 0.05) * 0.55

    # classic wee-woo police siren
    sf = 660 + 260 * np.sin(2 * math.pi * 1.8 * t)
    s_ph = 2 * math.pi * np.cumsum(sf) / SR
    siren = (np.sin(s_ph) * 0.6 + np.sin(s_ph * 2) * 0.15) * np.minimum(1.0, t / 0.1) * np.minimum(1.0, (dur - t) / 0.12)
    return (whistle + siren * 0.7)


def make_bgm(dur=12.8):
    # Cheerful light pentatonic Spring Festival pluck loop
    n = int(SR * dur)
    sig = np.zeros(n)
    # C major pentatonic notes (Hz)
    scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5]
    melody = [
        0, 2, 3, 4, 3, 2, 1, 2,
        3, 4, 5, 4, 3, 2, 0, -1,
        2, 3, 4, 3, 2, 1, 0, 1,
        2, 3, 2, 1, 0, -1, 0, -1,
    ]
    step = dur / len(melody)
    for idx, note in enumerate(melody):
        if note < 0:
            continue
        pos = int(idx * step * SR)
        ln = int(min(step * 1.4, dur - idx * step) * SR)
        t = np.arange(ln) / SR
        f = scale[note]
        tone = (np.sin(2 * math.pi * f * t) * 0.7 + np.sin(2 * math.pi * f * 2 * t) * 0.2) * np.exp(-t / 0.22)
        # soft wooden drum beat on even steps
        drum = np.sin(2 * math.pi * 130 * np.exp(-t / 0.04) * t) * np.exp(-t / 0.07) * (0.28 if idx % 2 == 0 else 0.12)
        end = min(n, pos + ln)
        sig[pos:end] += (tone * 0.45 + drum)[:end - pos]
    return sig


def main():
    save_mp3("fuse.mp3", make_fuse(1.6))
    save_mp3("boom_tiny.mp3", make_boom(0.32, 260, 95, 0.025, 0.012, 1800, grit=0.1))
    save_mp3("boom_small.mp3", make_boom(0.55, 210, 72, 0.045, 0.02, 1400, grit=0.3))
    save_mp3("boom_mid.mp3", make_boom(0.85, 165, 52, 0.075, 0.032, 1050, grit=0.55))
    save_mp3("boom_big.mp3", make_boom(1.25, 130, 38, 0.12, 0.05, 760, grit=0.85))
    save_mp3("boom_mega.mp3", make_boom(1.75, 105, 28, 0.19, 0.08, 560, grit=1.25))
    save_mp3("multi_pop.mp3", make_multi_pop(2.1))
    save_mp3("rocket.mp3", make_rocket(1.5))
    save_mp3("clang_light.mp3", make_clang(heavy=False))
    save_mp3("clang_heavy.mp3", make_clang(heavy=True))
    save_mp3("splash.mp3", make_splash(1.2))
    save_mp3("splat.mp3", make_splat(0.85))
    save_mp3("crunch.mp3", make_crunch(0.75))
    save_mp3("siren.mp3", make_siren(1.9))
    save_mp3("bgm.mp3", make_bgm(12.8), bitrate="96k")


if __name__ == "__main__":
    main()
