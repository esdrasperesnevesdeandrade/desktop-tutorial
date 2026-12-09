#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
python3 -m venv .venv
. .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
[ -f config.yaml ] || cp config.exemplo.yaml config.yaml
python -m camwatch baixar-modelos
echo "Pronto. Rode: .venv/bin/python -m camwatch"
