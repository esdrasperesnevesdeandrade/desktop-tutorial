"""Alertas: gravados no banco (aparecem nas telas) e enviados pelo Telegram."""
from __future__ import annotations

import logging
import queue
import threading
from pathlib import Path

import requests

from .db import Database, agora

log = logging.getLogger("camwatch.alertas")


class Alertas:
    def __init__(self, db: Database, cfg_telegram: dict, data_dir: Path, nome_hospital: str):
        self.db = db
        self.tg = cfg_telegram
        self.data_dir = data_dir
        self.nome_hospital = nome_hospital
        self._fila: queue.Queue = queue.Queue(maxsize=500)
        self._thread = threading.Thread(target=self._enviar_loop, daemon=True, name="telegram")
        self._thread.start()

    @property
    def telegram_ativo(self) -> bool:
        return bool(self.tg.get("ativo") and self.tg.get("token") and self.tg.get("chat_id"))

    def disparar(self, tipo: str, mensagem: str, foto: str | None = None,
                 camera_id: int | None = None, pessoa_id: int | None = None) -> int:
        aid = self.db.execute(
            "INSERT INTO alertas (ts, tipo, mensagem, foto, camera_id, pessoa_id) VALUES (?,?,?,?,?,?)",
            (agora(), tipo, mensagem, foto, camera_id, pessoa_id),
        )
        log.warning("ALERTA [%s] %s", tipo, mensagem)
        if self.telegram_ativo:
            try:
                self._fila.put_nowait((f"🏥 {self.nome_hospital}\n⚠️ {mensagem}", foto))
            except queue.Full:
                log.error("Fila do Telegram cheia; alerta não enviado")
        return aid

    def testar_telegram(self) -> tuple[bool, str]:
        if not self.telegram_ativo:
            return False, "Telegram não configurado (veja config.yaml)."
        try:
            self._enviar(f"🏥 {self.nome_hospital}\n✅ Teste do sistema de monitoramento.", None)
            return True, "Mensagem enviada."
        except Exception as e:  # noqa: BLE001
            return False, f"Falhou: {e}"

    def _enviar(self, texto: str, foto: str | None) -> None:
        base = f"https://api.telegram.org/bot{self.tg['token']}"
        chat = self.tg["chat_id"]
        caminho = (self.data_dir / foto) if foto else None
        if caminho and caminho.exists():
            with open(caminho, "rb") as fh:
                r = requests.post(f"{base}/sendPhoto", data={"chat_id": chat, "caption": texto[:1000]},
                                  files={"photo": fh}, timeout=20)
        else:
            r = requests.post(f"{base}/sendMessage", data={"chat_id": chat, "text": texto}, timeout=20)
        if not r.ok:
            raise RuntimeError(f"Telegram respondeu {r.status_code}: {r.text[:200]}")

    def _enviar_loop(self) -> None:
        while True:
            texto, foto = self._fila.get()
            for tentativa in range(3):
                try:
                    self._enviar(texto, foto)
                    break
                except Exception as e:  # noqa: BLE001
                    log.error("Erro ao enviar Telegram (tentativa %d): %s", tentativa + 1, e)
                    threading.Event().wait(5 * (tentativa + 1))
