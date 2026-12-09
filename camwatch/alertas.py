"""Alertas: gravados no banco (aparecem nas telas) e enviados pelo Telegram.

O Telegram é a única comunicação do sistema com a internet.
A configuração é feita pela tela "Telegram" do sistema (ou, se preferir, no config.yaml).
"""
from __future__ import annotations

import logging
import queue
import threading
from pathlib import Path

import requests

from .db import Database, agora

log = logging.getLogger("camwatch.alertas")

TIPOS_ALERTA = {
    "portaria_nao_autorizada": ("🚪", "Funcionário passou por portaria que não é a de funcionários"),
    "desconhecido": ("❓", "Pessoa não cadastrada na portaria de funcionários"),
    "permanencia_longa": ("⏱️", "Funcionário há muitas horas na unidade sem registrar saída"),
    "camera_offline": ("📷", "Câmera sem imagem (fora do ar)"),
    "camera_online": ("✅", "Câmera voltou a funcionar"),
}


class Alertas:
    def __init__(self, db: Database, cfg_telegram: dict, data_dir: Path, nome_hospital: str):
        self.db = db
        self._tg_arquivo = dict(cfg_telegram or {})
        self.data_dir = data_dir
        self.nome_hospital = nome_hospital
        self._fila: queue.Queue = queue.Queue(maxsize=500)
        self._thread = threading.Thread(target=self._enviar_loop, daemon=True, name="telegram")
        self._thread.start()

    # ---------------------------------------------------------- configuração
    @property
    def tg(self) -> dict:
        """Configuração do Telegram: a da tela do sistema tem prioridade sobre o config.yaml."""
        base = {"ativo": False, "token": "", "chat_id": "", "tipos": list(TIPOS_ALERTA)}
        base.update({k: v for k, v in self._tg_arquivo.items() if v not in (None, "")})
        base.update(self.db.conf("telegram", {}) or {})
        return base

    def salvar_tg(self, **valores) -> None:
        atual = self.db.conf("telegram", {}) or {}
        atual.update(valores)
        self.db.salvar_conf("telegram", atual)

    @property
    def telegram_ativo(self) -> bool:
        t = self.tg
        return bool(t.get("ativo") and t.get("token") and t.get("chat_id"))

    # --------------------------------------------------------------- alertas
    def disparar(self, tipo: str, mensagem: str, foto: str | None = None,
                 camera_id: int | None = None, pessoa_id: int | None = None) -> int:
        aid = self.db.execute(
            "INSERT INTO alertas (ts, tipo, mensagem, foto, camera_id, pessoa_id) VALUES (?,?,?,?,?,?)",
            (agora(), tipo, mensagem, foto, camera_id, pessoa_id),
        )
        log.warning("ALERTA [%s] %s", tipo, mensagem)
        t = self.tg
        if self.telegram_ativo and tipo in t.get("tipos", []):
            icone = TIPOS_ALERTA.get(tipo, ("⚠️",))[0]
            try:
                self._fila.put_nowait((f"🏥 {self.nome_hospital}\n{icone} {mensagem}", foto))
            except queue.Full:
                log.error("Fila do Telegram cheia; alerta não enviado")
        return aid

    # -------------------------------------------------------------- Telegram
    def _api(self, metodo: str, token: str | None = None, **kw):
        token = token or self.tg["token"]
        r = requests.post(f"https://api.telegram.org/bot{token}/{metodo}", timeout=20, **kw)
        try:
            j = r.json()
        except ValueError:
            j = {}
        if not j.get("ok"):
            desc = j.get("description") or f"HTTP {r.status_code}"
            raise RuntimeError(desc)
        return j["result"]

    def verificar_token(self, token: str) -> tuple[bool, str]:
        try:
            eu = self._api("getMe", token)
            return True, f"@{eu.get('username')}"
        except requests.RequestException:
            return False, "Sem acesso à internet (o computador precisa acessar api.telegram.org)."
        except RuntimeError as e:
            return False, "Token inválido. Copie de novo o token que o @BotFather enviou." \
                if "Unauthorized" in str(e) or "Not Found" in str(e) else str(e)

    def buscar_grupos(self, token: str) -> list[dict]:
        """Grupos/conversas em que o bot recebeu mensagem ou foi adicionado."""
        grupos: dict[str, dict] = {}
        for up in self._api("getUpdates", token, data={"timeout": 0}):
            for chave in ("message", "my_chat_member", "channel_post", "edited_message"):
                chat = (up.get(chave) or {}).get("chat")
                if chat:
                    nome = chat.get("title") or " ".join(
                        x for x in (chat.get("first_name"), chat.get("last_name")) if x) or str(chat["id"])
                    grupos[str(chat["id"])] = {"id": str(chat["id"]), "nome": nome,
                                               "tipo": {"private": "conversa"}.get(chat.get("type"), "grupo")}
        return list(grupos.values())

    def testar_telegram(self) -> tuple[bool, str]:
        if not self.telegram_ativo:
            return False, "Telegram não configurado ou desativado."
        try:
            self._enviar(f"🏥 {self.nome_hospital}\n✅ Teste do sistema de monitoramento. "
                         f"Os alertas chegarão neste grupo.", None)
            return True, "Mensagem de teste enviada. Confira o grupo no Telegram."
        except requests.RequestException:
            return False, "Sem acesso à internet (o computador precisa acessar api.telegram.org)."
        except Exception as e:  # noqa: BLE001
            return False, f"Falhou: {e}"

    def _enviar(self, texto: str, foto: str | None) -> None:
        chat = self.tg["chat_id"]
        caminho = (self.data_dir / foto) if foto else None
        if caminho and caminho.exists():
            with open(caminho, "rb") as fh:
                self._api("sendPhoto", data={"chat_id": chat, "caption": texto[:1000]}, files={"photo": fh})
        else:
            self._api("sendMessage", data={"chat_id": chat, "text": texto})

    def _enviar_loop(self) -> None:
        while True:
            texto, foto = self._fila.get()
            for tentativa in range(5):
                try:
                    self._enviar(texto, foto)
                    break
                except Exception as e:  # noqa: BLE001
                    msg = str(e).replace(self.tg.get("token") or "\0", "***")  # não grava o token no log
                    log.error("Erro ao enviar Telegram (tentativa %d): %s", tentativa + 1, msg)
                    threading.Event().wait(min(60, 5 * 2 ** tentativa))
