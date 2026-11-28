#!/usr/bin/env bash
# Gera capturas de tela em docs/screenshots usando Xvfb + Vulkan por software (lavapipe).
# Em uma máquina com GPU basta: godot --path . res://tests/screenshot_tour.tscn -- menu
set -e
cd "$(dirname "$0")/.."
export VK_ICD_FILENAMES=${VK_ICD_FILENAMES:-/usr/share/vulkan/icd.d/lvp_icd.json}
xvfb-run -a -s "-screen 0 1600x900x24" godot --path . --resolution 1600x900 res://tests/screenshot_tour.tscn -- "$@"
