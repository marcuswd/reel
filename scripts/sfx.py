#!/usr/bin/env python3
"""Pack de efeitos sonoros próprio (sintetizado, sem licença de terceiros).

    python scripts/sfx.py [pasta] [--force]      (padrão: public/_lib/sfx)

Nomes usados pelo planejador (src/core/timeline.ts): whoosh, whoosh-2, whoosh-soft, swoosh,
glitch, riser, impact, hit-soft, pop, pop-soft, tick, click, chime.
Cada nome tem 3 variações: <nome>.mp3, <nome>.2.mp3 e <nome>.3.mp3 (mesmo pico e duração, outro
ruído e outra afinação); o plano escolhe uma por sfx.seed (SFX_VARIANTS em src/core/timeline.ts).
Arquivo que já existe não é regravado (outro ffmpeg mudaria os bytes); --force regrava tudo.
Para trocar um efeito por um de banco (pnpm audio:get), salve com o mesmo nome em outra
pasta e aponte "sfx.pack" do job para ela.
"""
import os
import subprocess
import sys
import tempfile

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

SR = 48000
ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
FORCE = "--force" in sys.argv
OUT = ARGS[0] if ARGS else "public/_lib/sfx"
rng = np.random.default_rng(11)


def t_(d):
    return np.arange(int(d * SR)) / SR


def bp(x, lo, hi):
    return sosfilt(butter(2, [lo, hi], btype="band", fs=SR, output="sos"), x)


def hp(x, f):
    return sosfilt(butter(2, f, btype="high", fs=SR, output="sos"), x)


def lp(x, f):
    return sosfilt(butter(2, f, btype="low", fs=SR, output="sos"), x)


def whoosh(d=0.6, peak=0.2, width=0.11, lo=(250, 1400), hi=(1400, 7000), r=None):
    r = r or rng
    t = t_(d)
    n = r.standard_normal((len(t), 2))
    a = bp(n[:, 0], *lo) * np.exp(-((t - peak) / width) ** 2)
    b = bp(n[:, 1], *hi) * np.exp(-((t - peak - 0.03) / (width * 0.75)) ** 2)
    m = a + 0.6 * b
    pan = np.clip((t - 0.05) / 0.35, 0, 1)
    return np.stack([m * (1 - 0.6 * pan), m * (0.4 + 0.6 * pan)], 1)


def swoosh(f0=300, f1=3000, band=(800, 6000), r=None):
    r = r or rng
    t = t_(0.45)
    f = f0 + f1 * (t / 0.45) ** 1.5
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.15
    n = bp(r.standard_normal(len(t)), *band)
    env = np.exp(-((t - 0.17) / 0.09) ** 2)
    return (n * 0.8 + tone) * env


def glitch(r=None):
    rng_ = r or rng
    out = np.zeros(int(0.35 * SR))
    for i in range(7):
        s = int(i * 0.045 * SR)
        d = int(0.03 * SR)
        f = rng_.uniform(200, 2400)
        tt = t_(0.03)
        seg = np.sign(np.sin(2 * np.pi * f * tt)) * 0.4 + bp(rng_.standard_normal(d), 2000, 9000) * 0.5
        out[s : s + d] += seg[: len(out[s : s + d])] * (1 - i / 9)
    return out


def riser(d=1.6, f0=200, f1=1800, r=None):
    r = r or rng
    t = t_(d)
    f = f0 + f1 * (t / d) ** 2
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.2
    n = bp(r.standard_normal(len(t)), 500, 8000) * 0.6
    env = (t / d) ** 2.2 * np.clip((d - t) / 0.03, 0, 1)
    return (tone + n) * env


def impact(strong=True, f0=42, r=None):
    r = r or rng
    t = t_(1.2)
    f = f0 + 90 * np.exp(-t * 30)
    thump = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * (5 if strong else 12))
    slap = bp(r.standard_normal(len(t)), 600, 5000) * np.exp(-t * (30 if strong else 50))
    tail = lp(r.standard_normal(len(t)), 900) * np.exp(-t * 3) * 0.2
    return thump + slap * 0.6 + (tail if strong else 0)


def pop(f0=420, f1=1300, d=0.14):
    t = t_(d)
    f = f0 + (f1 - f0) * (1 - np.exp(-t * 60))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 30)


def tick(f=2600, r=None):
    r = r or rng
    t = t_(0.06)
    return (np.sin(2 * np.pi * f * t) * 0.6 + hp(r.standard_normal(len(t)), 5000) * 0.3) * np.exp(-t * 90)


def click(f=1800, r=None):
    r = r or rng
    t = t_(0.08)
    a = hp(r.standard_normal(len(t)), 2500) * np.exp(-t * 160)
    b = np.sin(2 * np.pi * f * t) * np.exp(-t * 120) * 0.5
    return a + b


def chime(notes=((0, 1318.5), (0.09, 1975.5))):
    out = np.zeros(int(1.5 * SR))
    for s, f in notes:
        t = t_(1.3)
        g = (np.sin(2 * np.pi * f * t) * np.exp(-t * 3) + 0.3 * np.sin(2 * np.pi * 2.76 * f * t) * np.exp(-t * 8)) * np.minimum(1, t / 0.001)
        i = int(s * SR)
        out[i : i + len(g)] += g
    return out


SFX = {
    "whoosh": whoosh(),
    "whoosh-2": whoosh(0.7, 0.2, 0.08, (400, 2500), (2000, 9000)),
    "whoosh-soft": lp(whoosh(0.8, 0.27, 0.16)[:, 0], 2500),
    "swoosh": swoosh(),
    "glitch": glitch(),
    "riser": riser(),
    "impact": impact(True),
    "hit-soft": impact(False),
    "pop": pop(),
    "pop-soft": pop(300, 900, 0.12),
    "tick": tick(),
    "click": click(),
    "chime": chime(),
}


# variações: outro gerador (não mexe na sequência do pack base) e parâmetros vizinhos, com o mesmo pico e duração
def variants(k):
    r = np.random.default_rng(100 + k)
    j = (1.12, 0.9)[k - 2]  # afinação/banda: uma acima, uma abaixo
    return {
        "whoosh": whoosh(width=0.11 * (2 - j), lo=(250 * j, 1400 * j), hi=(1400 * j, 7000 * j), r=r),
        "whoosh-2": whoosh(0.7, 0.2, 0.08 * (2 - j), (400 * j, 2500 * j), (2000 * j, 9000), r=r),
        "whoosh-soft": lp(whoosh(0.8, 0.27, 0.16 * (2 - j), r=r)[:, 0], 2500 * j),
        "swoosh": swoosh(300 * j, 3000 * j, (800 * j, 6000 * j), r=r),
        "glitch": glitch(r=r),
        "riser": riser(1.6, 200 * j, 1800 * j, r=r),
        "impact": impact(True, 42 * j, r=r),
        "hit-soft": impact(False, 42 * j, r=r),
        "pop": pop(420 * j, 1300 * j),
        "pop-soft": pop(300 * j, 900 * j, 0.12),
        "tick": tick(2600 * j, r=r),
        "click": click(1800 * j, r=r),
        "chime": chime(((0, 1318.5), (0.09, 1760.0)) if k == 2 else ((0, 1174.7), (0.09, 1568.0))),
    }


VARIANTS = {f"{name}.{k}": x for k in (2, 3) for name, x in variants(k).items()}


def save(name, x):
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    x = x / (np.max(np.abs(x)) + 1e-9) * 0.89
    with tempfile.TemporaryDirectory() as d:
        wav = os.path.join(d, "a.wav")
        wavfile.write(wav, SR, (x * 32767).astype(np.int16))
        out = os.path.join(OUT, name + ".mp3")
        # mp3 curto às vezes não é reconhecido pelo ffprobe sem "-f mp3" (pontuação baixa na detecção):
        # tenta outra taxa até o arquivo abrir sozinho
        for rate in ("192k", "160k", "224k", "128k"):
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-ar", str(SR), "-b:a", rate, out], check=True)
            if subprocess.run(["ffprobe", "-v", "error", out], capture_output=True).returncode == 0:
                break
        else:
            raise SystemExit(f"{out}: o ffprobe não reconhece o arquivo")


os.makedirs(OUT, exist_ok=True)
n = 0
for k, v in {**SFX, **VARIANTS}.items():
    if FORCE or not os.path.exists(os.path.join(OUT, k + ".mp3")):
        save(k, v)
        n += 1
print(f"{n} efeitos gravados em {OUT} ({len(SFX)} nomes, {len(SFX) + len(VARIANTS)} arquivos)")
