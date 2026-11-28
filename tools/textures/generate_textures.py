#!/usr/bin/env python3
"""Gera texturas PBR originais (albedo + normal) para a UPA.

Todas as texturas são procedurais, criadas por este script, e podem ser
distribuídas sob a licença do projeto (ver ASSET_LICENSES.md).

Uso:  python3 tools/textures/generate_textures.py [pasta_saida]
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
    os.path.dirname(__file__), "..", "..", "assets", "textures", "architecture")
RNG = np.random.default_rng(1977)


def value_noise(size, cells, octaves=4, seed=0):
    """Ruído de valor fractal, periódico (tileable)."""
    rng = np.random.default_rng(seed)
    out = np.zeros((size, size), np.float32)
    amp, total = 1.0, 0.0
    for o in range(octaves):
        c = cells * (2 ** o)
        grid = rng.random((c, c)).astype(np.float32)
        x = np.linspace(0, c, size, endpoint=False)
        xi = x.astype(int)
        xf = x - xi
        xf = xf * xf * (3 - 2 * xf)
        x0, x1 = xi % c, (xi + 1) % c
        a = grid[np.ix_(x0, x0)]
        b = grid[np.ix_(x0, x1)]
        cc = grid[np.ix_(x1, x0)]
        d = grid[np.ix_(x1, x1)]
        fy = xf[:, None]
        fx = xf[None, :]
        layer = (a * (1 - fx) + b * fx) * (1 - fy) + (cc * (1 - fx) + d * fx) * fy
        out += layer * amp
        total += amp
        amp *= 0.5
    return out / total


def normal_from_height(h, strength=2.0):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    nz = np.ones_like(h)
    n = np.stack([-dx, dy, nz], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return ((n * 0.5 + 0.5) * 255).astype(np.uint8)


def save(name, rgb, height, strength=2.0):
    os.makedirs(OUT, exist_ok=True)
    rgb = np.clip(rgb, 0, 1)
    Image.fromarray((rgb * 255).astype(np.uint8)).save(os.path.join(OUT, f"{name}_albedo.png"))
    Image.fromarray(normal_from_height(height, strength)).save(os.path.join(OUT, f"{name}_normal.png"))
    print("ok", name)


def grid_lines(size, count, width, ):
    """Máscara 1 nas juntas de uma grade periódica."""
    m = np.zeros((size, size), np.float32)
    step = size // count
    for i in range(count):
        p = i * step
        for w in range(-width, width + 1):
            m[(p + w) % size, :] = 1
            m[:, (p + w) % size] = 1
    return m


def tint(base, var, n):
    return np.array(base, np.float32)[None, None, :] + (n[..., None] - 0.5) * var


S = 1024

# 1. Granilite claro (piso da recepção/espera) – 2 m x 2 m, juntas a cada 1 m
n = value_noise(S, 6, 5, seed=1)
rgb = tint((0.80, 0.79, 0.76), 0.08, n)
for col, prob in [((0.25, 0.25, 0.27), 0.010), ((0.55, 0.52, 0.47), 0.020),
                  ((0.95, 0.95, 0.93), 0.020), ((0.42, 0.33, 0.28), 0.006)]:
    mask = RNG.random((S, S)) < prob
    mask = mask | np.roll(mask, 1, 0) | np.roll(mask, 1, 1)
    rgb[mask] = col
joint = grid_lines(S, 2, 2)
rgb[joint > 0] = (0.55, 0.56, 0.55)
save("granilite", rgb, n * 0.2 - joint * 0.5, 3.0)

# 2. Porcelanato cinza 60x60 (corredores/salas) – 1,2 m, 2x2 placas
n = value_noise(S, 8, 4, seed=2)
rgb = tint((0.72, 0.73, 0.74), 0.06, n)
joint = grid_lines(S, 2, 2)
rgb[joint > 0] = (0.48, 0.48, 0.47)
save("porcelanato", rgb, n * 0.1 - joint * 0.6, 3.0)

# 3. Piso vinílico verde-claro (sala vermelha/observação) – manta contínua
n = value_noise(S, 10, 5, seed=3)
fleck = (RNG.random((S, S)) < 0.03).astype(np.float32)
rgb = tint((0.62, 0.72, 0.66), 0.05, n) + fleck[..., None] * 0.06
save("vinilico", rgb, n * 0.08, 1.5)

# 4. Pintura acrílica de parede (branco gelo)
n = value_noise(S, 16, 5, seed=4)
rgb = tint((0.90, 0.90, 0.87), 0.035, n)
save("parede", rgb, n * 0.6, 1.2)

# 5. Barrado (faixa inferior em tinta epóxi azul-esverdeada)
n = value_noise(S, 16, 4, seed=5)
rgb = tint((0.47, 0.67, 0.68), 0.04, n)
save("barrado", rgb, n * 0.3, 1.0)

# 6. Forro modular mineral 625 mm (1,25 m → 2x2 placas)
n = value_noise(S, 32, 3, seed=6)
perf = (RNG.random((S, S)) < 0.05).astype(np.float32)
rgb = tint((0.93, 0.93, 0.91), 0.03, n) - perf[..., None] * 0.08
grid = grid_lines(S, 2, 5)
rgb[grid > 0] = (0.97, 0.97, 0.97)
save("forro", rgb, n * 0.3 - perf * 0.4 + grid * 0.8, 2.0)

# 7. Asfalto do estacionamento
n = value_noise(S, 24, 6, seed=7)
grain = RNG.random((S, S)).astype(np.float32)
rgb = tint((0.20, 0.20, 0.21), 0.10, n) + (grain[..., None] - 0.5) * 0.08
save("asfalto", rgb, n * 0.5 + grain * 0.4, 2.0)

# 8. Calçada de concreto com juntas (1,5 m)
n = value_noise(S, 12, 5, seed=8)
rgb = tint((0.66, 0.65, 0.62), 0.10, n)
joint = grid_lines(S, 1, 3)
rgb[joint > 0] = (0.40, 0.40, 0.39)
save("concreto", rgb, n * 0.4 - joint * 0.5, 2.0)

# 9. Cerâmica branca 30x30 (banheiros) – 1,2 m → 4x4
n = value_noise(S, 8, 3, seed=9)
rgb = tint((0.94, 0.95, 0.95), 0.02, n)
joint = grid_lines(S, 4, 2)
rgb[joint > 0] = (0.75, 0.76, 0.76)
save("ceramica", rgb, n * 0.05 - joint * 0.6, 3.0)

# 10. Reboco texturizado de fachada
n = value_noise(S, 40, 5, seed=10)
rgb = tint((0.93, 0.92, 0.88), 0.05, n)
save("fachada", rgb, n * 1.0, 2.5)

# 11. Grama
n = value_noise(S, 20, 6, seed=11)
blades = RNG.random((S, S)).astype(np.float32)
rgb = np.stack([0.20 + n * 0.12, 0.38 + n * 0.15 + blades * 0.06, 0.12 + n * 0.05], -1)
save("grama", rgb, blades * 0.5 + n * 0.5, 2.0)

# 12. Madeira (portas internas laminadas, MDF claro)
x = np.linspace(0, 1, S)[None, :]
n = value_noise(S, 4, 4, seed=12)
streak = np.sin((x * 60 + n * 6) * np.pi) * 0.5 + 0.5
rgb = np.stack([0.78 + streak * 0.05, 0.66 + streak * 0.05, 0.50 + streak * 0.04], -1) + (n[..., None] - .5) * .05
save("porta_mdf", rgb, streak * 0.2, 1.0)

# Textura de UI: fundo do menu (gradiente com faixa)
os.makedirs(os.path.join(OUT, "..", "ui"), exist_ok=True)
img = Image.new("RGB", (64, 512))
d = ImageDraw.Draw(img)
for y in range(512):
    t = y / 511
    d.line([(0, y), (64, y)], fill=(int(10 + 20 * t), int(40 + 50 * t), int(60 + 40 * t)))
img.save(os.path.join(OUT, "..", "ui", "gradiente_menu.png"))
print("concluido")
