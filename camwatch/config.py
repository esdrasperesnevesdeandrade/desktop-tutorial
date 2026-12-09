"""Leitura da configuração do hospital (config.yaml)."""
from __future__ import annotations

import copy
import os
from pathlib import Path

import yaml

DEFAULTS = {
    "hospital": {"nome": "Hospital", "unidade": "Unidade Principal"},
    "data_dir": "./dados",
    "web": {
        "host": "0.0.0.0",
        "port": 8080,
        "secret_key": "",  # gerada automaticamente se vazia
    },
    "telegram": {"ativo": False, "token": "", "chat_id": ""},
    "reconhecimento": {
        # similaridade (cosseno) do modelo SFace: >= limiar_confirmado é a pessoa;
        # entre limiar_conferir e limiar_confirmado vai para a tela "Conferir".
        "limiar_confirmado": 0.40,
        "limiar_conferir": 0.30,
        "tamanho_minimo_rosto": 60,  # pixels; rostos menores são ignorados
        "analisar_a_cada_ms": 300,
        # mesma pessoa na mesma câmera dentro deste intervalo = mesma passagem
        "intervalo_mesma_passagem_s": 90,
    },
    "jornada": {
        # alerta se um funcionário está "dentro" há mais que isto
        "alerta_permanencia_horas": 14,
        # alerta quando um rosto desconhecido passa pela portaria de funcionários
        "alerta_desconhecido_portaria_funcionarios": True,
    },
    "privacidade": {
        "dias_guardar_fotos_eventos": 30,
        "dias_guardar_desconhecidos": 7,
    },
}


def _merge(base: dict, extra: dict) -> dict:
    out = copy.deepcopy(base)
    for k, v in (extra or {}).items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = _merge(out[k], v)
        else:
            out[k] = v
    return out


class Config:
    def __init__(self, path: str | os.PathLike = "config.yaml"):
        self.path = Path(path)
        raw = {}
        if self.path.exists():
            with open(self.path, encoding="utf-8") as fh:
                raw = yaml.safe_load(fh) or {}
        self.data = _merge(DEFAULTS, raw)
        base = self.path.parent if self.path.parent != Path("") else Path(".")
        d = Path(self.data["data_dir"])
        self.data_dir = d if d.is_absolute() else (base / d).resolve()
        self.data_dir.mkdir(parents=True, exist_ok=True)
        (self.data_dir / "fotos").mkdir(exist_ok=True)
        (self.data_dir / "eventos").mkdir(exist_ok=True)
        (self.data_dir / "modelos").mkdir(exist_ok=True)

    def __getitem__(self, key):
        return self.data[key]

    @property
    def db_path(self) -> Path:
        return self.data_dir / "camwatch.db"

    @property
    def models_dir(self) -> Path:
        return self.data_dir / "modelos"
