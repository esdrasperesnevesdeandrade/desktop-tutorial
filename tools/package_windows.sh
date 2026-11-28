#!/usr/bin/env bash
# Exporta a build Windows e cria builds/PlantaoPE_v<versão>_windows.zip
set -euo pipefail
cd "$(dirname "$0")/.."
VER=$(grep -oP 'config/version="\K[^"]+' project.godot)
OUT=builds/windows
rm -rf "$OUT"; mkdir -p "$OUT"
godot --headless --path . --import >/dev/null 2>&1 || true
godot --headless --path . --export-release "Windows Desktop" "$OUT/PlantaoPE.exe"
godot --headless -s tools/godot/write_notices.gd -- "$OUT/THIRD_PARTY_NOTICES.txt"
cat > "$OUT/LEIA-ME.txt" <<TXT
Plantão PE — Simulador Médico 3D  v$VER

Jogo FICTÍCIO e educativo. Não é produto oficial do SUS, do Ministério da Saúde
nem do Governo de Pernambuco. Conteúdo clínico demonstrativo, pendente de
validação profissional — não utilize para decisões reais.

Executar: PlantaoPE.exe
Autoteste (abre um plantão e fecha; código 0 = OK):
  PlantaoPE.console.exe -- --autoteste

Controles: WASD mover · mouse olhar · E interagir · F usar · TAB inventário
M mapa · P celular · L lanterna · ESC pausa · F12 captura de tela
TXT
rm -f "builds/PlantaoPE_v${VER}_windows.zip"
(cd "$OUT" && zip -q -9 "../PlantaoPE_v${VER}_windows.zip" ./*)
ls -la builds "$OUT"
