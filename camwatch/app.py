"""Monta o sistema: banco, reconhecimento, câmeras, alertas e tarefas periódicas."""
from __future__ import annotations

import logging
import threading

from .acesso import ControleAcesso
from .alertas import Alertas
from .cameras import GerenciadorCameras
from .config import Config
from .db import Database
from .faces import FaceEngine, Galeria

log = logging.getLogger("camwatch")


class Sistema:
    def __init__(self, cfg: Config, iniciar_cameras: bool = True):
        self.cfg = cfg
        self.db = Database(cfg.db_path)
        rec = cfg["reconhecimento"]
        self.engine = FaceEngine(cfg.models_dir, int(rec["tamanho_minimo_rosto"]))
        self.galeria = Galeria()
        self.galeria.carregar(self.db)
        self.alertas = Alertas(self.db, cfg["telegram"], cfg.data_dir, cfg["hospital"]["nome"])
        self.acesso = ControleAcesso(self.db, cfg, self.alertas)
        self.cameras = GerenciadorCameras(self.db, self.engine, self.galeria, self.acesso, self.alertas, rec)
        self._parar = threading.Event()
        if iniciar_cameras:
            self.cameras.sincronizar()
            threading.Thread(target=self._tarefas, daemon=True, name="tarefas").start()

    def recarregar_galeria(self):
        self.galeria.carregar(self.db)

    def _tarefas(self):
        contador = 0
        while not self._parar.wait(60):
            contador += 1
            try:
                self.acesso.verificar_permanencia_longa()
                if contador % 60 == 1:  # de hora em hora
                    self.acesso.limpar_antigos()
            except Exception:  # noqa: BLE001
                log.exception("Erro nas tarefas periódicas")

    def parar(self):
        self._parar.set()
        self.cameras.parar_todos()
