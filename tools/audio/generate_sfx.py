#!/usr/bin/env python3
"""Sintetiza efeitos sonoros originais (WAV 16-bit mono 44,1 kHz).

Todos os sons são gerados matematicamente por este script (sem amostras
de terceiros). Uso: python3 tools/audio/generate_sfx.py
"""
import os
import wave

import numpy as np

SR = 44100
ROOT = os.path.join(os.path.dirname(__file__), "..", "..", "assets", "audio")
rng = np.random.default_rng(7)


def t(sec):
    return np.arange(int(SR * sec)) / SR


def env(n, a=0.005, r=0.05):
    e = np.ones(n)
    na, nr = int(SR * a), int(SR * r)
    if na:
        e[:na] = np.linspace(0, 1, na)
    if nr:
        e[-nr:] *= np.linspace(1, 0, nr)
    return e


def lowpass(x, k=0.05):
    y = np.zeros_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc += k * (v - acc)
        y[i] = acc
    return y


def write(sub, name, x, gain=0.8):
    x = np.asarray(x, np.float64)
    peak = np.max(np.abs(x)) or 1.0
    x = (x / peak * gain * 32767).astype(np.int16)
    d = os.path.join(ROOT, sub)
    os.makedirs(d, exist_ok=True)
    with wave.open(os.path.join(d, name + ".wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(x.tobytes())
    print("ok", sub, name)


# Bipe de batimento do monitor (tom curto ~ 1 kHz)
x = t(0.09)
write("sfx", "monitor_bipe", np.sin(2 * np.pi * 980 * x) * env(len(x), 0.002, 0.03), 0.5)

# Alarme de prioridade média (3 tons)
seq = []
for f in (880, 880, 660):
    x = t(0.16)
    seq.append(np.sin(2 * np.pi * f * x) * env(len(x), 0.005, 0.04))
    seq.append(np.zeros(int(SR * 0.08)))
write("sfx", "monitor_alarme", np.concatenate(seq + [np.zeros(int(SR * 0.4))]), 0.6)

# Carga do desfibrilador: tom ascendente
x = t(2.2)
f = 600 + 2400 * (x / x[-1]) ** 1.5
ph = 2 * np.pi * np.cumsum(f) / SR
write("sfx", "desfibrilador_carga", (np.sin(ph) * 0.6 + np.sin(ph * 2) * 0.2) * env(len(x), 0.05, 0.05), 0.45)

# Pronto para choque: bipe contínuo
x = t(0.8)
write("sfx", "desfibrilador_pronto", np.sign(np.sin(2 * np.pi * 1500 * x)) * 0.3 * env(len(x), 0.01, 0.02), 0.35)

# Choque: estalo grave + ruído
x = t(0.5)
noise = rng.normal(0, 1, len(x))
thump = np.sin(2 * np.pi * 70 * x) * np.exp(-x * 9)
write("sfx", "desfibrilador_choque", (thump + lowpass(noise, 0.2) * np.exp(-x * 25)) * env(len(x), 0.001, 0.1), 0.9)

# Porta abrindo (ruído filtrado + rangido leve)
x = t(0.7)
noise = lowpass(rng.normal(0, 1, len(x)), 0.03)
creak = np.sin(2 * np.pi * (180 + 60 * np.sin(x * 9)) * x) * 0.15 * np.exp(-x * 3)
write("sfx", "porta_abrir", (noise + creak) * env(len(x), 0.02, 0.2), 0.5)

# Porta fechando (batida)
x = t(0.35)
knock = np.sin(2 * np.pi * 110 * x) * np.exp(-x * 30) + lowpass(rng.normal(0, 1, len(x)), 0.1) * np.exp(-x * 40)
write("sfx", "porta_fechar", knock * env(len(x), 0.001, 0.05), 0.7)

# Passos em piso duro (4 variações)
for i in range(4):
    x = t(0.16)
    n = lowpass(rng.normal(0, 1, len(x)), 0.25 + i * 0.05)
    write("sfx", f"passo_{i}", n * np.exp(-x * 45) * env(len(x), 0.001, 0.03), 0.35)

# Clique de interface
x = t(0.05)
write("ui", "clique", np.sin(2 * np.pi * 1800 * x) * np.exp(-x * 90), 0.4)

# Notificação do celular
seq = []
for f in (1046, 1318):
    x = t(0.12)
    seq.append(np.sin(2 * np.pi * f * x) * env(len(x), 0.005, 0.06))
write("ui", "notificacao", np.concatenate(seq), 0.45)

# Ambiente: ar-condicionado/ventilação (loop de 6 s, ruído marrom + zumbido 60 Hz)
x = t(6.0)
brown = np.cumsum(rng.normal(0, 1, len(x)))
brown -= lowpass(brown, 0.0005)
hum = np.sin(2 * np.pi * 60 * x) * 0.15 + np.sin(2 * np.pi * 120 * x) * 0.05
amb = brown / np.max(np.abs(brown)) + hum
fade = int(SR * 0.3)  # cruzamento para loop sem estalo
amb[:fade] = amb[:fade] * np.linspace(0, 1, fade) + amb[-fade:] * np.linspace(1, 0, fade)
write("ambient", "hvac_loop", amb[:-fade], 0.25)

# Ambiente externo: vento leve + trânsito distante
x = t(8.0)
wind = lowpass(rng.normal(0, 1, len(x)), 0.01) * (0.6 + 0.4 * np.sin(x * 0.8))
amb = wind
fade = int(SR * 0.5)
amb[:fade] = amb[:fade] * np.linspace(0, 1, fade) + amb[-fade:] * np.linspace(1, 0, fade)
write("ambient", "externo_loop", amb[:-fade], 0.3)
