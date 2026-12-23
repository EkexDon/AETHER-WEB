#!/usr/bin/env python3
"""The music and the sounds of a trailer, made from nothing but numbers:

    node events.mjs youtube | python3 music.py out.wav

There is no recording in it by anybody else, so nobody else has a right to it.
Needs numpy and scipy.
"""
import json
import sys

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt
from scipy.io import wavfile

SR = 48000
rng = np.random.default_rng(7)
cut = json.load(sys.stdin)
BEAT = cut["beat"]
N = int((cut["length"] + 0.02) * SR)

# Three buses: music that ducks under the kick, drums, and sounds of the app.
music, drums, sounds, room = (np.zeros((N, 2)) for _ in range(4))
duck = np.ones(N)


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def filt(x, kind, freq, order=2):
    return sosfilt(butter(order, np.array(freq) / (SR / 2), kind, output="sos"), x, axis=0)


def put(bus, x, t, gain=1.0, pan=0.0, send=0.0):
    """Mix mono or stereo `x` into `bus` at second `t`; `send` goes to the room."""
    i = int(round(t * SR))
    if i < 0:
        x, i = x[-i:], 0
    x = x[: max(0, N - i)]
    if len(x) == 0:
        return
    if x.ndim == 1:
        a = (pan + 1) * np.pi / 4
        x = np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.2
    bus[i : i + len(x)] += x * gain
    if send:
        room[i : i + len(x)] += x * gain * send


def time(seconds):
    return np.arange(int(seconds * SR)) / SR


def fade(x, a=0.002, r=0.01):
    n, m = int(a * SR), int(r * SR)
    e = np.ones(len(x))
    e[:n] = np.linspace(0, 1, n) ** 2 if n else 1
    if m:
        e[-m:] *= np.linspace(1, 0, m)
    return x * (e[:, None] if x.ndim == 2 else e)


# ── Instruments ──
def keys(note, length, touch=1.0):
    """An electric piano: a soft bell on a warm sine."""
    f = hz(note)
    t = time(length + 0.9)
    env = np.exp(-t * (1.5 + (note - 60) * 0.02)) * np.where(t < length, 1, np.exp(-(t - length) * 9))
    wobble = 1 + 0.0006 * np.sin(2 * np.pi * 4.6 * t)
    body = np.sin(2 * np.pi * f * t * wobble + (1.5 * touch * np.exp(-t * 4) + 0.35) * np.sin(2 * np.pi * f * t))
    body += 0.30 * np.sin(4 * np.pi * f * t + 0.8 * touch * np.exp(-t * 6) * np.sin(6 * np.pi * f * t)) * np.exp(-t * 2.2)
    tine = 0.16 * touch * np.sin(2 * np.pi * f * 7 * t) * np.exp(-t * 13)
    low = 0.22 * np.sin(np.pi * f * t) * np.exp(-t * 3)
    return fade((body + tine + low) * env, 0.003, 0.05)


def pluck(note, bright=1.0):
    f = hz(note)
    t = time(0.75)
    x = sum(np.sin(2 * np.pi * f * k * t + k) * np.exp(-t * (6 + 5.5 * k / bright)) / k ** 1.25 for k in range(1, 9) if f * k < 16000)
    return fade(x * 0.7, 0.0015, 0.05)


def pad(notes, length):
    t = time(length + 1.2)
    out = np.zeros((len(t), 2))
    for note in notes:
        for side in (0, 1):
            for cents in (-7, 0, 6):
                f = hz(note) * 2 ** ((cents + side * 3) / 1200)
                phase = rng.random()
                out[:, side] += 2 * ((f * t + phase) % 1) - 1
    out = filt(filt(out, "low", 2100, 1), "high", 190, 1)
    env = np.clip(t / 0.5, 0, 1) ** 1.5 * np.where(t < length, 1, np.exp(-(t - length) * 3.5))
    return fade(out * env[:, None] / len(notes) / 3, 0.01, 0.1)


def bass(note, length, drive=1.0):
    f = hz(note)
    t = time(length + 0.08)
    env = np.clip(t / 0.006, 0, 1) * np.where(t < length, np.exp(-t * 1.3), np.exp(-(t - length) * 60) * np.exp(-length * 1.3))
    x = np.sin(2 * np.pi * f * t) + 0.32 * np.sin(4 * np.pi * f * t) * np.exp(-t * 4) + 0.12 * np.sin(6 * np.pi * f * t) * np.exp(-t * 7)
    return fade(np.tanh(x * 1.3 * drive) * env, 0.003, 0.02)


def kick(power=1.0):
    t = time(0.42)
    phase = 2 * np.pi * (47 * t + (118 / 30) * (1 - np.exp(-t * 30)) + (300 / 210) * (1 - np.exp(-t * 210)))
    x = np.sin(phase) * np.exp(-t * 8.5)
    click = filt(rng.standard_normal(len(t)), "high", 2500) * np.exp(-t * 420) * 0.16
    return fade(np.tanh((x + click) * 1.5) * power, 0.0006, 0.04)


def clap():
    t = time(0.32)
    n = filt(rng.standard_normal(len(t)), "band", [900, 5200], 1)
    env = sum(np.where(t >= d, np.exp(-(t - d) * 190), 0) for d in (0, 0.011, 0.021)) * 0.5 + np.where(t >= 0.028, np.exp(-(t - 0.028) * 21), 0)
    return fade(n * env, 0.0005, 0.05)


def snap():
    t = time(0.2)
    n = filt(rng.standard_normal(len(t)), "band", [1500, 3600], 2) * np.exp(-t * 55)
    return fade(n + 0.3 * np.sin(2 * np.pi * 1850 * t) * np.exp(-t * 90), 0.0005, 0.03)


def hat(length=0.05):
    t = time(length * 4)
    return fade(filt(rng.standard_normal(len(t)), "high", 7800, 3) * np.exp(-t / length * 1.6), 0.0005, 0.01)


def crash():
    t = time(2.2)
    x = filt(rng.standard_normal((len(t), 2)), "high", 3200, 1)
    return fade(x * (0.6 * np.exp(-t * 14) + 0.4 * np.exp(-t * 2.6))[:, None], 0.001, 0.2)


def swell(length, low=400, high=5000, back=False):
    """Air: noise whose colour rises, for things that move."""
    t = time(length)
    x = np.zeros((len(t), 2))
    p = t / length
    for i, f in enumerate(np.geomspace(low, high, 9)):
        where = np.exp(-(((p * 1.05) - i / 8) ** 2) / 0.03)
        x += filt(rng.standard_normal((len(t), 2)), "band", [f * 0.72, min(f * 1.38, 20000)], 1) * where[:, None]
    env = p ** 2.2 * np.clip((1 - p) / 0.04, 0, 1) if not back else np.sin(np.pi * p) ** 1.6
    return x * env[:, None]


def boom(f=41, length=1.7):
    t = time(length)
    x = np.sin(2 * np.pi * (f * t + (52 / 16) * (1 - np.exp(-t * 16)))) * np.exp(-t * 2.6)
    knock = filt(rng.standard_normal(len(t)), "low", 900) * np.exp(-t * 45) * 0.7
    return fade(np.tanh((x + knock) * 1.4), 0.001, 0.2)


# Hands on the computer.
def key(kind):
    t = time(0.09)
    tone = {"key": 1.0, "space": 0.72, "enter": 0.62}[kind] * rng.uniform(0.93, 1.07)
    down = filt(rng.standard_normal(len(t)), "band", [1500 * tone, 5200 * tone], 1) * np.exp(-t * 260)
    body = np.sin(2 * np.pi * 255 * tone * t) * np.exp(-t * 85) * 0.55
    up = np.where(t > 0.042, np.exp(-(t - 0.042) * 420), 0) * filt(rng.standard_normal(len(t)), "high", 3200) * 0.22
    return fade(down + body + up, 0.0004, 0.01)


def mouse():
    t = time(0.13)
    tick = lambda d, f: np.where(t >= d, np.exp(-(t - d) * 520), 0) * (np.sin(2 * np.pi * f * (t - d)) + 0.7 * filt(rng.standard_normal(len(t)), "high", 3000))
    return fade(tick(0, 2100) + 0.6 * tick(0.075, 2600), 0.0003, 0.01)


def bell(notes, gap=0.07):
    x = np.zeros(int(1.5 * SR))
    for i, n in enumerate(notes):
        t = time(1.5 - i * gap)
        f = hz(n)
        x[len(x) - len(t):] += (np.sin(2 * np.pi * f * t) + 0.25 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 9)) * np.exp(-t * 5.5) * np.clip(t / 0.002, 0, 1)
    return fade(x, 0, 0.1)


# ── Harmony ──
# Root for the bass, then the voicing for the keys.
CHORDS = {
    "F": (29, [57, 60, 64, 67]), "Am": (33, [55, 60, 64, 67]), "Dm": (26, [57, 60, 64, 65]), "Bb": (34, [57, 60, 62, 65]),
    "C": (24, [55, 60, 62, 64]), "Gm": (31, [57, 58, 62, 65]), "Csus": (24, [55, 60, 62, 65]),
}


def at(track, beat):
    now = track[0][1]
    for b, v in track:
        if b <= beat + 1e-6:
            now = v
    return now


END = cut["length"] / BEAT
mood_at = lambda b: at(cut["music"], b)
chord_at = lambda b: CHORDS[at(cut["chords"], b)]


def hit(t, power=1.0):
    put(drums, kick(), t, 0.47 * power)
    i, n = int(t * SR), int(0.30 * SR)
    curve = 1 - 0.55 * power * np.exp(-np.linspace(0, 5, n))
    duck[i : i + n] = np.minimum(duck[i : i + n], curve[: max(0, len(duck[i : i + n]))])


# Chords: long pads under everything that has a floor.
starts = [b for b, _ in cut["chords"]]
for b, nxt in zip(starts, starts[1:] + [END]):
    mood = mood_at(b)
    root, notes = chord_at(b)
    if mood in ("pile", "breath"):
        continue
    length = (nxt - b) * BEAT
    level = {"open": 0.30, "warm": 0.24, "groove": 0.24, "dark": 0.26, "full": 0.32, "bare": 0.16, "wait": 0.12, "end": 0.30}[mood]
    if mood == "end":
        length -= 1.6
    put(music, pad([n - 12 for n in notes[:2]] + notes, length), b * BEAT, level, send=0.5)

# The rhythm, in steps of a quarter of a beat.
for step in range(int(END * 4)):
    b = step / 4
    mood = mood_at(b)
    root, notes = chord_at(b)
    t = b * BEAT
    bar = step % 16
    soft = rng.uniform(0.85, 1.0)
    swing = 0.012 if step % 2 else 0

    if mood in ("warm", "groove", "full", "dark"):
        strums = {"warm": (0, 6, 12), "groove": (0, 3, 6, 10, 12), "full": (0, 4, 8, 12), "dark": (0, 7, 10)}[mood]
        if bar in strums:
            for i, n in enumerate(notes):
                put(music, keys(n + (0 if mood != "dark" else -12 if i == 0 else 0), 0.42 if mood != "full" else 0.3, soft), t + i * 0.006, 0.135 * soft, pan=(i - 1.5) * 0.42, send=0.34)

        # Broken chords above.
        if mood in ("groove", "dark", "full") and step % 2 == 0 or mood == "warm" and step % 4 == 2:
            ladder = notes + [notes[0] + 12, notes[1] + 12]
            n = ladder[[0, 2, 4, 1, 3, 5, 2, 4][(step // 2) % 8]] + (12 if mood != "dark" else 0)
            x = pluck(n, 1.0 if mood != "dark" else 0.7)
            g = 0.17 * soft
            put(music, x, t, g, pan=-0.4, send=0.25)
            for k in (1, 2, 3):
                put(music, x, t + k * 0.75 * BEAT, g * 0.42 ** k, pan=0.85 if k % 2 else -0.85, send=0.3)

        # Bass
        lines = {"warm": {0: 1.4, 6: 0.4, 10: 0.9}, "groove": {0: 0.65, 3: 0.3, 6: 0.65, 10: 0.4, 13: 0.4}, "dark": {0: 0.4, 2: 0.2, 6: 0.4, 8: 0.4, 11: 0.2, 14: 0.4}, "full": {0: 0.8, 4: 0.8, 8: 0.8, 12: 0.8}}[mood]
        if bar in lines:
            # High enough for the speaker of a phone.
            put(music, bass(root + (12 if root < 34 else 0), lines[bar] * BEAT, 1.7 if mood == "dark" else 1.25), t, 0.25)

        # Drums
        beats = {"warm": (0, 10), "groove": (0, 4, 8, 12), "dark": (0, 4, 8, 12), "full": (0, 4, 8, 12)}[mood]
        if bar in beats:
            hit(t, 0.8 if mood == "warm" else 1.0)
        if bar in (4, 12):
            put(drums, snap() if mood == "warm" else clap(), t, 0.20 if mood == "warm" else 0.25, send=0.25)
        if mood != "warm" and step % 4 == 2:
            put(drums, hat(0.06), t, 0.17 * soft, pan=0.18)
        if mood in ("groove", "full", "dark") and step % 4 in (1, 3):
            put(drums, hat(0.022), t + swing, 0.085 * soft, pan=-0.25)

    if mood == "wait" and step % 4 == 0:  # the clock runs, nothing else does
        put(sounds, pluck(72, 0.5), t, 0.055, pan=0.2, send=0.9)
        put(drums, kick(), t, 0.18)
    if mood == "pile" and step % 4 == 0 and b >= 1:
        put(drums, hat(0.02), t, 0.07)

# ── What happens in the picture ──
SCALE = [65, 69, 72, 74, 76, 79, 81]
last = -1.0
for e in cut["events"]:
    t, kind = e["t"], e["kind"]
    if kind in ("key", "space", "enter"):
        if t - last < 0.028:  # faster than fingers
            continue
        last = t
        put(sounds, key(kind), t, {"key": 0.11, "space": 0.13, "enter": 0.21}[kind] * rng.uniform(0.8, 1.05), pan=rng.uniform(-0.15, 0.15), send=0.05)
    elif kind == "click":
        put(sounds, mouse(), t, 0.10, send=0.06)
    elif kind == "pop":
        put(sounds, keys(SCALE[e["step"]], 0.35, 0.9), t, 0.22, pan=(-1) ** e["step"] * 0.25, send=0.45)
        put(sounds, pluck(SCALE[e["step"]] + 12), t, 0.10, pan=(-1) ** e["step"] * -0.3, send=0.5)
        put(drums, kick(), t, 0.30)
    elif kind == "merge":
        for i, n in enumerate(reversed(SCALE)):
            put(sounds, pluck(n, 0.8), t + 0.12 + i * (e["length"] - 0.4) / 7, 0.13, pan=0.5 - i / 6, send=0.7)
        put(sounds, swell(e["length"], 250, 7000), t, 0.32)
    elif kind == "hit":
        put(drums, boom(), t, 0.50)
        put(drums, crash(), t, 0.10, send=0.3)
        root, notes = chord_at(t / BEAT)
        for i, n in enumerate(notes + [notes[0] + 12, notes[2] + 12]):
            put(music, keys(n, 1.5, 1.2), t + i * 0.012, 0.15, pan=(i - 2.5) * 0.2, send=0.55)
        put(drums, filt(swell(1.6, 7000, 900, True), "high", 1500), t - 0.1, 0.10)
    elif kind == "card":
        put(sounds, swell(0.42, 300, 3800), t - 0.40, 0.20)
        put(drums, boom(46, 0.8), t, 0.34)
    elif kind == "swap":
        put(drums, boom(46, 0.6), t, 0.26)
    elif kind == "wipe":
        put(sounds, swell(0.5, 700, 3000, True), t, 0.07)
    elif kind == "place":
        root, notes = chord_at(t / BEAT)
        put(sounds, keys(SCALE[e["step"]], 0.3, 1.0), t, 0.17, send=0.4)
        put(sounds, keys(SCALE[e["step"]] + 12, 0.3, 0.6), t, 0.05, send=0.4)
    elif kind == "drop":
        root, notes = chord_at(t / BEAT)
        put(drums, boom(44, 1.2), t, 0.46)
        put(drums, clap(), t, 0.13, send=0.6)
        for i, n in enumerate(notes):
            put(music, keys(n, 0.5, 1.1), t, 0.13, pan=(i - 1.5) * 0.25, send=0.6)
    elif kind == "final":
        put(sounds, swell(0.9, 250, 6000), t - 0.88, 0.26)
        put(drums, boom(43.65, 2.4), t, 0.52)
        put(drums, crash(), t, 0.08, send=0.4)
        root, notes = chord_at(t / BEAT)
        for i, n in enumerate([root + 12, root + 24] + notes + [notes[0] + 12, notes[1] + 12, 79]):
            put(music, keys(n, 2.6, 0.9), t + i * 0.035, 0.12, pan=(i - 4) * 0.14, send=0.7)
        # A last thought, quiet and high.
        for i, (b, n) in enumerate([(2, 72), (2.75, 76), (3.5, 79), (4.25, 81), (5, 79), (8, 77), (8.75, 76), (9.5, 72), (10.25, 69), (11, 72)]):
            put(music, keys(n, 1.1, 0.7), t + b * BEAT, 0.095, pan=0.45 - (i % 5) * 0.22, send=0.8)
    elif kind == "snap":
        put(sounds, bell([84]), t, 0.10, pan=0.2, send=0.5)
    elif kind == "ask":
        put(sounds, bell([77, 72], 0.13), t, 0.15, send=0.8)
        put(drums, boom(41, 0.9), t, 0.30)
    elif kind == "done":
        put(sounds, bell([76, 81], 0.075), t, 0.085, pan=-0.15, send=0.5)

# ── The room and the mix ──
t = time(2.0)
ir = rng.standard_normal((len(t), 2)) * np.exp(-t * 3.4)[:, None]
ir = filt(filt(ir, "low", 5200, 1), "high", 260, 1)
ir[: int(0.014 * SR)] = 0
ir /= np.sqrt((ir ** 2).sum(0))
wet = np.stack([fftconvolve(room[:, c], ir[:, c])[:N] for c in (0, 1)], 1)

mix = filt(music, "high", 28, 2) * duck[:, None] + drums + sounds + wet * 0.55 * (0.4 + 0.6 * duck[:, None])
# Before the big hit there is nothing for a moment: that is what makes it big.
for b, mood in cut["music"]:
    if mood == "breath":
        big = next(e["t"] for e in cut["events"] if e["kind"] == "hit")
        i, j = int((big - 0.07) * SR), int(big * SR) - 40
        mix[i:j] *= np.linspace(1, 0, j - i)[:, None] ** 2
# A little more air, and a wider picture above the bass.
mix += 0.45 * filt(mix, "high", 1600, 1)
middle, side = mix.mean(1), (mix[:, 0] - mix[:, 1]) / 2
side = filt(side, "high", 200, 1) * 1.6
mix = np.stack([middle + side, middle - side], 1)
mix = np.tanh(mix * 1.05) / 1.05
tail = int(0.9 * SR)
mix[-tail:] *= np.linspace(1, 0, tail)[:, None] ** 1.5
print(f"{cut['name']}: {len(mix) / SR:.2f} s, peak {20 * np.log10(np.abs(mix).max()):.1f} dB", file=sys.stderr)
wavfile.write(sys.argv[1], SR, (np.clip(mix, -1, 1) * 0.98).astype(np.float32))
