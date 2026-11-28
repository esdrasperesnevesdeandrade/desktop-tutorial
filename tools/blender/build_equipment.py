"""Gera a biblioteca de equipamentos e mobiliário provisórios (GLB).

Uso:  /opt/bpyenv/bin/python tools/blender/build_equipment.py [id ...]
Sem argumentos gera todos. Saída: assets/models/<categoria>/<id>.glb
Cada modelo é "provisório nível 1" (ver docs/ASSET_PIPELINE.md) e será
substituído por versões detalhadas mantendo id, escala, origem e nós nomeados.
"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from bpy_kit import M, box, caster, cyl, finish, reset, sphere, torus, tube, wheel  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
MODELS = {}


def model(mid, cat, keep=()):
    def deco(fn):
        MODELS[mid] = (cat, fn, keep)
        return fn
    return deco


# ---------------------------------------------------------------- mobiliário
@model("maca", "equipment")
def maca():
    for x in (-0.85, 0.85):
        for y in (-0.28, 0.28):
            caster((x, y, 0), 0.06)
            cyl(0.018, 0.55, (x, y, 0.13), M("cromado"))
    box((1.9, 0.62, 0.06), (0, 0, 0.66), M("aco_pintado"), 0.01)
    box((1.25, 0.6, 0.09), (0.3, 0, 0.72), M("napa_azul"), 0.035)
    # encosto elevado
    box((0.62, 0.6, 0.09), (-0.6, 0, 0.78), M("napa_azul"), 0.035, rot=(0, -28, 0))
    for y in (-0.34, 0.34):  # grades laterais
        tube([(-0.6, y, 0.75), (-0.6, y, 0.98), (0.7, y, 0.98), (0.7, y, 0.75)], 0.012, M("cromado"))
    tube([(0.95, -0.28, 0.7), (1.0, -0.28, 0.9), (1.0, 0.28, 0.9), (0.95, 0.28, 0.7)], 0.014, M("cromado"))


@model("cama_hospitalar", "equipment")
def cama():
    for x in (-0.9, 0.9):
        for y in (-0.38, 0.38):
            caster((x, y, 0), 0.06)
    box((1.95, 0.85, 0.22), (0, 0, 0.15), M("aco_pintado"), 0.02)
    box((1.9, 0.86, 0.14), (0.05, 0, 0.55), M("napa_verde"), 0.05)
    box((0.06, 0.95, 0.55), (-1.0, 0, 0.45), M("plastico_bege"), 0.025)  # cabeceira
    box((0.06, 0.95, 0.42), (1.0, 0, 0.42), M("plastico_bege"), 0.025)   # peseira
    box((1.0, 0.04, 0.3), (-0.2, -0.47, 0.62), M("plastico_bege"), 0.015)  # grade
    box((1.0, 0.04, 0.3), (-0.2, 0.47, 0.62), M("plastico_bege"), 0.015)
    box((0.58, 0.82, 0.06), (-0.62, 0, 0.82), M("tecido_branco"), 0.03, rot=(0, -15, 0))  # travesseiro
    box((0.2, 0.02, 0.12), (0.35, -0.5, 0.7), M("plastico_cinza"), 0.01)  # controle


@model("longarina_3", "props")
def longarina():
    box((1.65, 0.06, 0.05), (0, 0.05, 0.38), M("aco_pintado"), 0.01)
    for x in (-0.65, 0.65):
        box((0.06, 0.5, 0.04), (x, 0.05, 0.0), M("aco_pintado"), 0.01)
        box((0.05, 0.05, 0.38), (x, 0.05, 0.0), M("aco_pintado"), 0.01)
    for x in (-0.53, 0, 0.53):
        box((0.48, 0.45, 0.03), (x, 0, 0.43), M("azul_cadeira"), 0.012)
        box((0.48, 0.03, 0.40), (x, 0.24, 0.48), M("azul_cadeira"), 0.012, rot=(-8, 0, 0))
        box((0.03, 0.03, 0.4), (x, 0.24, 0.30), M("aco_pintado"))


@model("cadeira_escritorio", "props")
def cadeira_escritorio():
    for i in range(5):
        a = i * 2 * math.pi / 5
        box((0.3, 0.04, 0.03), (math.cos(a) * 0.15, math.sin(a) * 0.15, 0.05), M("plastico_preto"),
            rot=(0, 0, math.degrees(a)))
        wheel((math.cos(a) * 0.3, math.sin(a) * 0.3, 0.03), 0.03, 0.025, "Y")
    cyl(0.025, 0.38, (0, 0, 0.06), M("cromado"))
    box((0.48, 0.46, 0.07), (0, 0, 0.44), M("napa_preta"), 0.03)
    box((0.45, 0.06, 0.48), (0, 0.24, 0.55), M("napa_preta"), 0.03, rot=(-6, 0, 0))


@model("cadeira_simples", "props")
def cadeira_simples():
    for x in (-0.2, 0.2):
        for y in (-0.2, 0.2):
            cyl(0.012, 0.45, (x, y, 0), M("aco_pintado"), seg=8)
    box((0.44, 0.44, 0.04), (0, 0, 0.45), M("plastico_cinza"), 0.015)
    box((0.42, 0.03, 0.32), (0, 0.21, 0.55), M("plastico_cinza"), 0.012)
    for x in (-0.2, 0.2):
        cyl(0.012, 0.42, (x, 0.21, 0.45), M("aco_pintado"), seg=8)


@model("mesa_computador", "props", keep=("screen",))
def mesa_computador():
    box((1.2, 0.6, 0.025), (0, 0, 0.73), M("mdf"), 0.005)
    for x in (-0.58, 0.58):
        box((0.025, 0.58, 0.73), (x, 0, 0), M("mdf"))
    box((1.15, 0.02, 0.4), (0, 0.28, 0.33), M("mdf"))  # painel de fundo
    # monitor
    box((0.2, 0.15, 0.015), (0, 0.12, 0.755), M("plastico_preto"), 0.005)
    box((0.04, 0.03, 0.2), (0, 0.15, 0.755), M("plastico_preto"))
    box((0.52, 0.045, 0.32), (0, 0.12, 0.9), M("plastico_preto"), 0.008)
    box((0.48, 0.002, 0.27), (0, 0.096, 0.925), M("tela_desligada"), name="screen")
    box((0.44, 0.15, 0.02), (0, -0.12, 0.755), M("plastico_preto"), 0.006)  # teclado
    box((0.06, 0.1, 0.03), (0.32, -0.12, 0.755), M("plastico_preto"), 0.012)  # mouse
    box((0.18, 0.4, 0.38), (0.42, 0.05, 0.0), M("plastico_preto"), 0.01)  # gabinete


@model("impressora", "props")
def impressora():
    box((0.42, 0.36, 0.22), (0, 0, 0), M("plastico_cinza"), 0.02)
    box((0.3, 0.2, 0.01), (0, -0.16, 0.12), M("tecido_branco"), rot=(12, 0, 0))
    box((0.1, 0.02, 0.03), (0.13, -0.18, 0.17), M("plastico_preto"))


@model("balcao_recepcao", "props")
def balcao():
    box((3.6, 0.7, 0.75), (0, 0, 0), M("mdf_branco"), 0.01)
    box((3.7, 0.75, 0.03), (0, 0, 0.75), M("granito"), 0.005)
    box((3.6, 0.3, 0.35), (0, -0.22, 0.78), M("mdf_branco"), 0.01)  # balcão alto do público
    box((3.7, 0.36, 0.03), (0, -0.22, 1.13), M("granito"), 0.005)
    box((3.6, 0.02, 0.2), (0, -0.36, 0.45), M("napa_verde"))  # faixa colorida
    for x in (-0.6, 0.6):  # divisórias de vidro dos guichês
        box((0.02, 0.6, 0.55), (x, 0, 1.16), M("vidro"))
    for x in (-1.2, 0, 1.2):
        box((0.5, 0.04, 0.3), (x, 0.1, 0.78), M("plastico_preto"), 0.01)  # monitores
        box((0.4, 0.14, 0.02), (x, -0.05, 0.78), M("plastico_preto"))


@model("armario_aco", "props")
def armario():
    box((0.9, 0.45, 1.9), (0, 0, 0), M("aco_pintado"), 0.01)
    box((0.005, 0.01, 1.8), (0, -0.226, 0.05), M("plastico_cinza"))
    for x in (-0.05, 0.05):
        box((0.02, 0.03, 0.15), (x, -0.235, 1.0), M("cromado"))


@model("lixeira", "props")
def lixeira():
    cyl(0.17, 0.5, (0, 0, 0), M("plastico_branco"), seg=20)
    cyl(0.18, 0.04, (0, 0, 0.5), M("plastico_branco"), seg=20)
    box((0.12, 0.08, 0.03), (0, -0.2, 0.0), M("plastico_preto"))


@model("lixeira_infectante", "props")
def lixeira_inf():
    box((0.36, 0.32, 0.5), (0, 0, 0), M("plastico_branco"), 0.03)
    box((0.38, 0.34, 0.04), (0, 0, 0.5), M("plastico_branco"), 0.02)
    box((0.12, 0.005, 0.12), (0, -0.162, 0.25), M("laranja"))


@model("pia", "props")
def pia():
    box((0.8, 0.5, 0.85), (0, 0, 0), M("mdf_branco"), 0.01)
    box((0.82, 0.52, 0.03), (0, 0, 0.85), M("inox"))
    box((0.45, 0.35, 0.02), (0, -0.02, 0.86), M("cromado"))
    tube([(0, 0.18, 0.88), (0, 0.18, 1.12), (0, 0.04, 1.12), (0, 0.04, 1.05)], 0.012, M("cromado"))
    box((0.12, 0.08, 0.2), (0.32, 0.22, 1.1), M("plastico_branco"), 0.01)  # saboneteira


@model("biombo", "props")
def biombo():
    for i, x in enumerate((-0.55, 0, 0.55)):
        box((0.52, 0.03, 1.4), (x, 0, 0.25), M("lona_azul"))
        for xx in (x - 0.27, x + 0.27):
            cyl(0.012, 1.65, (xx, 0, 0), M("cromado"), seg=8)
        wheel((x, 0, 0.03), 0.03, 0.02)


@model("mesa_exame", "equipment")
def mesa_exame():  # divã de exame clínico + escadinha
    for x in (-0.85, 0.85):
        for y in (-0.28, 0.28):
            cyl(0.02, 0.7, (x, y, 0), M("aco_pintado"), seg=8)
    box((1.85, 0.62, 0.1), (0, 0, 0.7), M("napa_preta"), 0.035)
    box((0.55, 0.62, 0.08), (-0.72, 0, 0.82), M("napa_preta"), 0.03, rot=(0, -20, 0))
    box((0.5, 0.6, 0.002), (0.2, 0, 0.801), M("tecido_branco"))  # papel lençol
    box((0.4, 0.3, 0.2), (0.4, -0.55, 0), M("aco_pintado"), 0.01)  # escada 2 degraus
    box((0.4, 0.15, 0.2), (0.4, -0.48, 0.2), M("aco_pintado"), 0.01)


@model("negatoscopio", "equipment", keep=("screen",))
def negatoscopio():
    box((0.45, 0.08, 0.55), (0, 0, 0), M("plastico_branco"), 0.01)
    box((0.4, 0.005, 0.45), (0, -0.041, 0.05), M("tecido_branco"), name="screen")


@model("extintor", "props")
def extintor():
    cyl(0.08, 0.5, (0, 0, 0), M("vermelho"), seg=18)
    sphere(0.08, (0, 0, 0.5), M("vermelho"), seg=18, scale=(1, 1, 0.6))
    box((0.04, 0.05, 0.08), (0, 0, 0.54), M("plastico_preto"))
    tube([(0.03, -0.02, 0.58), (0.1, -0.06, 0.5), (0.1, -0.09, 0.25)], 0.01, M("plastico_preto"))


@model("bebedouro", "props")
def bebedouro():
    box((0.32, 0.32, 1.0), (0, 0, 0), M("plastico_branco"), 0.03)
    box((0.2, 0.06, 0.12), (0, -0.17, 0.75), M("plastico_cinza"), 0.01)
    cyl(0.13, 0.42, (0, 0, 1.0), M("agua"), seg=20)
    cyl(0.06, 0.04, (0, 0, 1.42), M("agua"), seg=16)
    box((0.22, 0.12, 0.02), (0, -0.2, 0.62), M("plastico_cinza"))


@model("ventilador_parede", "props")
def ventilador_parede():  # ventilador oscilante de parede, muito comum em salas de espera
    box((0.12, 0.08, 0.16), (0, 0.04, -0.08), M("plastico_preto"))  # suporte (origem no ponto de fixação)
    box((0.14, 0.2, 0.14), (0, -0.08, -0.1), M("plastico_preto"), 0.03)
    torus(0.24, 0.008, (0, -0.22, -0.03), M("plastico_preto"), rot=(90, 0, 0))
    for i in range(3):
        a = i * 120
        box((0.2, 0.01, 0.08), (math.cos(math.radians(a)) * 0.11, -0.22, -0.03 + math.sin(math.radians(a)) * 0.11),
            M("plastico_preto"), rot=(0, -a, 0), base=False)


@model("ar_condicionado", "props")
def ar_condicionado():  # split de parede (origem no centro da face traseira, no topo)
    box((0.95, 0.23, 0.3), (0, -0.115, -0.3), M("plastico_branco"), 0.04)
    box((0.85, 0.01, 0.05), (0, -0.232, -0.27), M("plastico_cinza"))


@model("painel_senha", "props", keep=("screen",))
def painel_senha():  # TV de chamada de senhas (fixada na parede, origem no topo traseiro)
    box((1.0, 0.06, 0.6), (0, -0.03, -0.6), M("plastico_preto"), 0.01)
    box((0.95, 0.002, 0.55), (0, -0.061, -0.575), M("tela_desligada"), name="screen")


# ---------------------------------------------------------------- equipamentos
@model("monitor_multiparametrico", "equipment", keep=("screen",))
def monitor():
    for i in range(5):
        a = i * 2 * math.pi / 5
        box((0.32, 0.04, 0.03), (math.cos(a) * 0.16, math.sin(a) * 0.16, 0.04), M("aco_pintado"),
            rot=(0, 0, math.degrees(a)))
        wheel((math.cos(a) * 0.3, math.sin(a) * 0.3, 0.03), 0.03, 0.025, "Y")
    cyl(0.02, 1.0, (0, 0, 0.06), M("cromado"), seg=10)
    box((0.2, 0.15, 0.04), (0, 0, 1.05), M("plastico_cinza"))
    box((0.38, 0.16, 0.3), (0, 0, 1.08), M("plastico_bege"), 0.02)
    box((0.31, 0.004, 0.22), (0, -0.081, 1.12), M("tela_desligada"), name="screen")
    tube([(0.15, -0.05, 1.1), (0.25, -0.1, 0.9), (0.3, -0.2, 0.75)], 0.005, M("plastico_preto"))
    tube([(0.12, -0.05, 1.1), (0.2, -0.15, 0.95), (0.35, -0.3, 0.8)], 0.004, M("plastico_cinza"))


@model("desfibrilador", "equipment", keep=("screen", "paddles"))
def desfibrilador():  # cardioversor portátil (origem na base)
    box((0.36, 0.28, 0.24), (0, 0, 0), M("plastico_cinza"), 0.02)
    box((0.36, 0.28, 0.03), (0, 0, 0.24), M("amarelo"), 0.01)
    box((0.17, 0.004, 0.12), (-0.07, -0.141, 0.09), M("tela_desligada"), name="screen")
    box((0.05, 0.01, 0.05), (0.1, -0.142, 0.16), M("amarelo"))   # seletor de energia
    box((0.05, 0.01, 0.03), (0.1, -0.142, 0.08), M("vermelho"))  # botão choque
    p1 = box((0.07, 0.1, 0.05), (0.21, -0.03, 0.12), M("plastico_preto"), 0.015, name="paddles")
    box((0.07, 0.1, 0.05), (0.21, 0.08, 0.12), M("plastico_preto"), 0.015, name="paddles")
    tube([(0.18, 0.0, 0.0), (0.25, -0.2, 0.05), (0.21, -0.03, 0.12)], 0.006, M("plastico_preto"))


@model("carro_emergencia", "equipment")
def carro_emergencia():
    for x in (-0.3, 0.3):
        for y in (-0.2, 0.2):
            caster((x, y, 0), 0.05)
    box((0.72, 0.5, 0.95), (0, 0, 0.1), M("vermelho"), 0.015)
    colors = ["plastico_branco", "amarelo", "lona_azul", "napa_verde", "plastico_branco"]
    for i, c in enumerate(colors):
        z = 0.15 + i * 0.17
        box((0.68, 0.01, 0.15), (0, -0.252, z), M("vermelho"), 0.005)
        box((0.25, 0.012, 0.025), (0, -0.258, z + 0.11), M(c))
    box((0.78, 0.55, 0.03), (0, 0, 1.05), M("plastico_cinza"), 0.01)
    box((0.04, 0.3, 0.4), (0.4, 0, 0.6), M("plastico_cinza"))  # tábua de RCP lateral
    box((0.3, 0.05, 0.1), (0.0, 0.29, 0.9), M("cromado"))  # puxador


@model("suporte_soro", "equipment")
def suporte_soro():
    for i in range(5):
        a = i * 2 * math.pi / 5
        box((0.3, 0.03, 0.025), (math.cos(a) * 0.15, math.sin(a) * 0.15, 0.04), M("cromado"),
            rot=(0, 0, math.degrees(a)))
        wheel((math.cos(a) * 0.28, math.sin(a) * 0.28, 0.025), 0.025, 0.02, "Y")
    cyl(0.013, 1.95, (0, 0, 0.05), M("cromado"), seg=10)
    for a in (0, 180):
        tube([(0, 0, 1.98), (math.cos(math.radians(a)) * 0.12, math.sin(math.radians(a)) * 0.12, 2.0),
              (math.cos(math.radians(a)) * 0.13, math.sin(math.radians(a)) * 0.13, 1.96)], 0.006, M("cromado"))
    box((0.1, 0.03, 0.18), (0.13, 0, 1.75), M("agua"), 0.012)  # bolsa de soro
    tube([(0.13, 0, 1.75), (0.15, -0.05, 1.3), (0.2, -0.1, 0.9)], 0.003, M("vidro"))


@model("cilindro_oxigenio", "equipment")
def cilindro():
    box((0.3, 0.3, 0.05), (0, 0, 0.03), M("aco_pintado"))
    wheel((-0.16, 0.1, 0.06), 0.06, 0.03)
    wheel((0.16, 0.1, 0.06), 0.06, 0.03)
    tube([(0, 0.15, 0.05), (0, 0.17, 1.0), (0, 0.1, 1.1)], 0.012, M("aco_pintado"))
    cyl(0.11, 1.0, (0, 0, 0.08), M("verde_o2"), seg=24)
    sphere(0.11, (0, 0, 1.08), M("verde_o2"), seg=20, scale=(1, 1, 0.55))
    cyl(0.025, 0.1, (0, 0, 1.13), M("cromado"))
    cyl(0.03, 0.03, (0.0, -0.04, 1.2), M("cromado"), rot=(90, 0, 0), base=False)  # manômetro
    cyl(0.02, 0.12, (0.06, 0, 1.18), M("vidro"))  # fluxômetro


@model("aspirador", "equipment")
def aspirador():
    for x in (-0.15, 0.15):
        for y in (-0.15, 0.15):
            caster((x, y, 0), 0.04)
    box((0.4, 0.4, 0.5), (0, 0, 0.08), M("plastico_branco"), 0.02)
    cyl(0.08, 0.25, (-0.08, 0, 0.58), M("vidro"))
    tube([(-0.08, 0, 0.83), (0.1, -0.1, 0.9), (0.2, -0.25, 0.6)], 0.008, M("vidro"))


@model("bomba_infusao", "equipment", keep=("screen",))
def bomba_infusao():
    box((0.2, 0.12, 0.22), (0, 0, 0), M("plastico_branco"), 0.015)
    box((0.12, 0.003, 0.05), (-0.02, -0.061, 0.15), M("tela_desligada"), name="screen")
    box((0.03, 0.06, 0.06), (0, 0.08, 0.1), M("cromado"))


@model("ventilador_mecanico", "equipment", keep=("screen",))
def ventilador_mecanico():
    for x in (-0.25, 0.25):
        for y in (-0.22, 0.22):
            caster((x, y, 0), 0.05)
    box((0.55, 0.5, 0.1), (0, 0, 0.1), M("aco_pintado"), 0.01)
    cyl(0.03, 0.75, (0, 0.1, 0.2), M("cromado"))
    box((0.4, 0.3, 0.32), (0, 0, 0.95), M("plastico_branco"), 0.02)
    box((0.3, 0.05, 0.25), (0, -0.16, 1.3), M("plastico_cinza"), 0.01, rot=(-15, 0, 0))
    box((0.27, 0.004, 0.2), (0, -0.19, 1.32), M("tela_desligada"), name="screen", rot=(-15, 0, 0))
    tube([(0.18, -0.1, 1.0), (0.4, -0.2, 1.1), (0.55, -0.1, 1.0), (0.6, 0.1, 0.9)], 0.018, M("vidro"))
    tube([(0.18, 0.0, 1.0), (0.38, -0.05, 1.2), (0.6, 0.05, 1.05)], 0.018, M("vidro"))


@model("cadeira_rodas", "equipment")
def cadeira_rodas():
    for x in (-0.3, 0.3):
        torus(0.28, 0.015, (x, 0.08, 0.3), M("pneu"), rot=(0, 90, 0))
        torus(0.25, 0.006, (x + (0.03 if x > 0 else -0.03), 0.08, 0.3), M("cromado"), rot=(0, 90, 0))
        wheel((x * 0.8, -0.32, 0.07), 0.07, 0.025)
        tube([(x * 0.9, 0.2, 0.95), (x * 0.9, 0.2, 0.48), (x * 0.9, -0.3, 0.48), (x * 0.9, -0.32, 0.14)], 0.012,
             M("cromado"))
        box((0.04, 0.4, 0.03), (x * 0.95, -0.05, 0.68), M("napa_preta"))
    box((0.5, 0.45, 0.02), (0, -0.05, 0.48), M("napa_preta"))
    box((0.5, 0.02, 0.4), (0, 0.2, 0.52), M("napa_preta"))
    box((0.18, 0.12, 0.01), (-0.12, -0.42, 0.12), M("plastico_preto"))
    box((0.18, 0.12, 0.01), (0.12, -0.42, 0.12), M("plastico_preto"))


# ----------------------------------------------------- itens de mão (coletáveis)
@model("estetoscopio", "equipment")
def estetoscopio():
    torus(0.12, 0.005, (0, 0, 0.006), M("plastico_preto"), arc=300, rot=(0, 0, 120))
    cyl(0.022, 0.012, (0.12, 0.0, 0.0), M("cromado"))  # campânula/diafragma
    for y in (-0.03, 0.03):
        tube([(-0.12, y, 0.006), (-0.18, y * 2, 0.006), (-0.22, y * 2.5, 0.006)], 0.003, M("cromado"))


@model("oximetro", "equipment")
def oximetro():
    box((0.06, 0.035, 0.03), (0, 0, 0), M("lona_azul"), 0.01)
    box((0.03, 0.02, 0.002), (0, 0, 0.03), M("tela_desligada"))


@model("termometro", "equipment")
def termometro():
    box((0.14, 0.02, 0.012), (0, 0, 0), M("plastico_branco"), 0.005)
    box((0.03, 0.012, 0.002), (0.02, 0, 0.012), M("tela_desligada"))


@model("glicosimetro", "equipment")
def glicosimetro():
    box((0.06, 0.09, 0.018), (0, 0, 0), M("plastico_cinza"), 0.008)
    box((0.04, 0.035, 0.002), (0, -0.015, 0.018), M("tela_desligada"))
    box((0.035, 0.05, 0.015), (0.06, 0, 0), M("plastico_branco"), 0.005)  # frasco de tiras


@model("esfigmomanometro", "equipment")
def esfigmo():
    box((0.14, 0.25, 0.03), (0, 0, 0), M("lona_azul"), 0.012)  # manguito dobrado
    cyl(0.03, 0.02, (0.11, -0.05, 0), M("plastico_branco"))  # manômetro
    sphere(0.03, (0.12, 0.12, 0.03), M("plastico_preto"), scale=(1, 1.4, 1))  # pera
    tube([(0.03, 0.1, 0.02), (0.08, 0.14, 0.03), (0.12, 0.1, 0.03)], 0.003, M("plastico_preto"))


@model("bandeja_intubacao", "equipment")
def bandeja_intubacao():
    box((0.4, 0.28, 0.03), (0, 0, 0), M("inox"), 0.008)
    box((0.03, 0.12, 0.025), (-0.12, 0, 0.03), M("cromado"), 0.006)  # cabo do laringoscópio
    tube([(-0.12, -0.06, 0.04), (-0.12, -0.1, 0.05), (-0.11, -0.12, 0.04)], 0.006, M("cromado"))  # lâmina
    tube([(0.0, -0.1, 0.035), (0.04, 0.0, 0.04), (0.02, 0.1, 0.035)], 0.005, M("vidro"))  # tubo orotraqueal
    for i in range(3):
        cyl(0.007, 0.1, (0.1 + i * 0.03, 0.0, 0.035), M("vidro"), rot=(90, 0, 0), base=False)  # seringas


# ------------------------------------------------------------ exterior/veículos
@model("ambulancia", "vehicles")
def ambulancia():
    for x in (-1.6, 1.5):
        for y in (-0.88, 0.88):
            cyl(0.36, 0.24, (x, y, 0.36), M("pneu"), rot=(90, 0, 0), base=False)
            cyl(0.2, 0.25, (x, y, 0.36), M("aco_pintado"), rot=(90, 0, 0), base=False)
    box((5.4, 1.95, 0.5), (0, 0, 0.35), M("plastico_branco"), 0.05)
    box((3.4, 1.95, 1.75), (-0.85, 0, 0.8), M("plastico_branco"), 0.06)  # baú
    box((1.6, 1.9, 1.0), (1.75, 0, 0.8), M("plastico_branco"), 0.15)    # cabine
    box((0.6, 1.8, 0.65), (2.35, 0, 1.05), M("vidro"), rot=(0, -28, 0))  # para-brisa
    box((0.8, 1.97, 0.55), (1.65, 0, 1.25), M("vidro"))                  # janelas laterais
    for y in (-0.985, 0.985):
        box((5.0, 0.02, 0.18), (-0.1, y, 0.95), M("vermelho"))
        box((3.2, 0.02, 0.06), (-0.85, y, 1.2), M("laranja"))
    box((0.02, 1.7, 0.18), (-2.56, 0, 0.95), M("vermelho"))
    box((0.6, 1.2, 0.12), (1.0, 0, 1.85), M("vermelho"), 0.03)  # giroflex
    for y in (-0.7, 0.7):
        box((0.04, 0.25, 0.12), (2.71, y, 0.6), M("farol"))


@model("carro_popular", "vehicles")
def carro_popular():
    for x in (-1.25, 1.25):
        for y in (-0.75, 0.75):
            cyl(0.3, 0.2, (x, y, 0.3), M("pneu"), rot=(90, 0, 0), base=False)
    box((3.9, 1.7, 0.6), (0, 0, 0.25), M("aco_pintado"), 0.12)
    box((2.0, 1.55, 0.55), (-0.25, 0, 0.82), M("vidro"), 0.12)
    box((2.1, 1.58, 0.06), (-0.25, 0, 1.36), M("aco_pintado"), 0.03)
    for y in (-0.6, 0.6):
        box((0.04, 0.3, 0.1), (1.95, y, 0.6), M("farol"))


@model("arvore", "props")
def arvore():
    cyl(0.12, 2.4, (0, 0, 0), M("tronco"), r2=0.08, seg=10)
    sphere(1.5, (0, 0, 3.3), M("folhagem"), seg=12, scale=(1.1, 1.1, 0.8), noise=0.25, seed=3)
    sphere(1.0, (0.7, 0.4, 2.8), M("folhagem"), seg=10, noise=0.3, seed=4)
    sphere(0.9, (-0.6, -0.5, 3.0), M("folhagem"), seg=10, noise=0.3, seed=5)


@model("aparelho_raiox", "equipment")
def raiox():
    box((2.0, 0.75, 0.7), (0, 0, 0), M("plastico_branco"), 0.03)  # mesa
    box((2.0, 0.7, 0.06), (0, 0, 0.7), M("napa_preta"), 0.02)
    box((0.25, 0.25, 2.2), (-1.3, 0.55, 0), M("plastico_branco"), 0.02)  # coluna
    box((0.9, 0.15, 0.12), (-0.9, 0.55, 1.9), M("plastico_branco"), 0.02)  # braço
    box((0.4, 0.35, 0.3), (-0.4, 0.4, 1.7), M("plastico_cinza"), 0.04)  # cabeçote/colimador
    box((0.5, 0.15, 1.6), (1.6, 0.6, 0.3), M("plastico_branco"), 0.02)  # bucky mural


def main(argv):
    ids = argv or list(MODELS)
    report = {}
    for mid in ids:
        cat, fn, keep = MODELS[mid]
        reset()
        fn()
        out = os.path.join(ROOT, "assets", "models", cat, f"{mid}.glb")
        os.makedirs(os.path.dirname(out), exist_ok=True)
        tris = finish(out, keep)
        report[mid] = {"categoria": cat, "arquivo": os.path.relpath(out, ROOT), "faces": tris}
        print(f"[ok] {mid:28s} {tris:6d} faces -> {os.path.relpath(out, ROOT)}")
    rep = os.path.join(ROOT, "assets", "models", "build_report.json")
    old = {}
    if os.path.exists(rep):
        old = json.load(open(rep))
    old.update(report)
    json.dump(old, open(rep, "w"), indent=2, ensure_ascii=False)


if __name__ == "__main__":
    main(sys.argv[1:])
