"""Leitura das câmeras (uma thread por câmera) e reconhecimento das pessoas que passam."""
from __future__ import annotations

import logging
import os
import threading
import time
from datetime import datetime

import cv2
import numpy as np

from .acesso import ControleAcesso
from .alertas import Alertas
from .faces import FaceEngine, Galeria

log = logging.getLogger("camwatch.cameras")

# Leitura RTSP por TCP: mais estável em redes de hospital (menos imagem "quebrada").
os.environ.setdefault("OPENCV_FFMPEG_CAPTURE_OPTIONS", "rtsp_transport;tcp")


def abrir_video(url: str) -> cv2.VideoCapture:
    fonte: str | int = int(url) if url.isdigit() else url  # "0" = webcam do computador
    if isinstance(fonte, int):
        return cv2.VideoCapture(fonte)
    return cv2.VideoCapture(fonte, cv2.CAP_FFMPEG, [
        cv2.CAP_PROP_OPEN_TIMEOUT_MSEC, 8000, cv2.CAP_PROP_READ_TIMEOUT_MSEC, 8000])


class CameraWorker(threading.Thread):
    def __init__(self, camera: dict, engine: FaceEngine, galeria: Galeria,
                 acesso: ControleAcesso, alertas: Alertas, cfg_rec: dict):
        super().__init__(daemon=True, name=f"cam-{camera['id']}")
        self.camera = camera
        self.engine = engine
        self.galeria = galeria
        self.acesso = acesso
        self.alertas = alertas
        self.cfg = cfg_rec
        self._parar = threading.Event()
        self._jpeg: bytes | None = None
        self._frame: np.ndarray | None = None
        self._caixas: list = []
        self._jpeg_lock = threading.Lock()
        self.online = False
        self.ultimo_frame: float = 0.0
        self._vistos: dict[int, float] = {}        # pessoa_id -> último registro
        self._desconhecidos: list[tuple[np.ndarray, float]] = []
        self._offline_desde: float | None = None
        self._alerta_offline_enviado = False
        self._ja_funcionou = False  # canal vazio do DVR nunca funciona: não gera alerta

    # ----------------------------------------------------------------- vídeo
    def parar(self):
        self._parar.set()

    def jpeg(self) -> bytes | None:
        with self._jpeg_lock:
            return self._jpeg

    def frame_atual(self) -> np.ndarray | None:
        with self._jpeg_lock:
            return None if self._frame is None else self._frame.copy()

    def run(self):
        espera = 2.0
        while not self._parar.is_set():
            cap = abrir_video(self.camera["url"])
            if not cap.isOpened():
                self._marcar_offline()
                self._parar.wait(espera)
                espera = min(espera * 2, 60)
                continue
            espera = 2.0
            log.info("Câmera %s conectada", self.camera["nome"])
            self._loop(cap)
            cap.release()
            self._marcar_offline()
            if self._parar.wait(espera):
                break

    def _marcar_offline(self):
        self.online = False
        agora = time.time()
        if self._offline_desde is None:
            self._offline_desde = agora
        if self._ja_funcionou and not self._alerta_offline_enviado and agora - self._offline_desde > 120:
            self._alerta_offline_enviado = True
            self.alertas.disparar("camera_offline",
                                  f"Câmera \"{self.camera['nome']}\" está sem imagem há mais de 2 minutos.",
                                  camera_id=self.camera["id"])

    def _marcar_online(self):
        if self._alerta_offline_enviado:
            self.alertas.disparar("camera_online", f"Câmera \"{self.camera['nome']}\" voltou a funcionar.",
                                  camera_id=self.camera["id"])
        self.online = True
        self._ja_funcionou = True
        self._offline_desde = None
        self._alerta_offline_enviado = False

    def _loop(self, cap: cv2.VideoCapture):
        intervalo = float(self.cfg["analisar_a_cada_ms"]) / 1000
        proxima_analise = 0.0
        eh_arquivo = os.path.isfile(self.camera["url"])
        fps_arquivo = cap.get(cv2.CAP_PROP_FPS) or 25
        falhas = 0
        while not self._parar.is_set():
            ok, frame = cap.read()
            if not ok or frame is None:
                falhas += 1
                if eh_arquivo:  # vídeo de teste: recomeça do início
                    cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                    if falhas > 3:
                        return
                    continue
                if falhas > 25:
                    return
                continue
            falhas = 0
            with self._jpeg_lock:
                self._frame = frame
            self._marcar_online()
            self.ultimo_frame = time.time()
            agora = time.monotonic()
            if agora >= proxima_analise and self.camera["funcao"] != "monitoramento":
                proxima_analise = agora + intervalo
                try:
                    self._caixas = self._analisar(frame)
                except Exception:  # noqa: BLE001
                    log.exception("Erro analisando câmera %s", self.camera["nome"])
            self._publicar(frame, self._caixas)
            if eh_arquivo:
                time.sleep(1 / fps_arquivo)

    def _publicar(self, frame: np.ndarray, caixas):
        h, w = frame.shape[:2]
        escala = 960 / w if w > 960 else 1.0
        img = cv2.resize(frame, (int(w * escala), int(h * escala))) if escala != 1.0 else frame.copy()
        for (x, y, fw, fh), texto, cor in caixas:
            x, y, fw, fh = (int(v * escala) for v in (x, y, fw, fh))
            cv2.rectangle(img, (x, y), (x + fw, y + fh), cor, 2)
            cv2.putText(img, texto, (x, max(15, y - 6)), cv2.FONT_HERSHEY_SIMPLEX, 0.55, cor, 2)
        cv2.putText(img, f"{self.camera['nome']}  {datetime.now():%d/%m %H:%M:%S}", (8, 22),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)
        ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 70])
        if ok:
            with self._jpeg_lock:
                self._jpeg = buf.tobytes()

    # ----------------------------------------------------------- reconhecimento
    def _analisar(self, frame: np.ndarray):
        caixas = []
        lim_ok = float(self.cfg["limiar_confirmado"])
        lim_conf = float(self.cfg["limiar_conferir"])
        janela = float(self.cfg["intervalo_mesma_passagem_s"])
        agora = time.time()
        for rosto in self.engine.rostos(frame):
            pessoa_id, sim = self.galeria.identificar(rosto.embedding)
            if pessoa_id is not None and sim >= lim_ok:
                status, cor = "confirmado", (0, 200, 0)
            elif pessoa_id is not None and sim >= lim_conf:
                status, cor = "conferir", (0, 200, 255)
            else:
                status, cor, pessoa_id = "desconhecido", (0, 0, 255), None
            nome = self.acesso.db.one("SELECT nome FROM pessoas WHERE id=?", (pessoa_id,))["nome"] \
                if pessoa_id else "Desconhecido"
            caixas.append((rosto.caixa, f"{nome} {sim:.2f}" if pessoa_id else nome, cor))

            if pessoa_id is not None:
                if agora - self._vistos.get(pessoa_id, 0) < janela:
                    self._vistos[pessoa_id] = agora  # ainda passando pela porta
                    continue
                self._vistos[pessoa_id] = agora
            else:
                if self._desconhecido_repetido(rosto.embedding, agora, janela):
                    continue
            foto = self.acesso.salvar_foto(self._recorte_evento(frame, rosto.caixa), f"cam{self.camera['id']}")
            self.acesso.registrar(self.camera, pessoa_id, sim, status, foto)
        return caixas

    def _desconhecido_repetido(self, emb: np.ndarray, agora: float, janela: float) -> bool:
        self._desconhecidos = [(e, t) for e, t in self._desconhecidos if agora - t < janela]
        for i, (e, _) in enumerate(self._desconhecidos):
            if float(e @ emb) >= float(self.cfg["limiar_conferir"]):
                self._desconhecidos[i] = (e, agora)
                return True
        self._desconhecidos.append((emb, agora))
        return False

    @staticmethod
    def _recorte_evento(frame: np.ndarray, caixa) -> np.ndarray:
        """Foto do evento: rosto com margem (não a imagem inteira, por privacidade)."""
        x, y, w, h = caixa
        H, W = frame.shape[:2]
        m = int(max(w, h) * 0.8)
        x0, y0 = max(0, x - m), max(0, y - m)
        x1, y1 = min(W, x + w + m), min(H, y + h + m)
        return frame[y0:y1, x0:x1]


class GerenciadorCameras:
    def __init__(self, db, engine, galeria, acesso, alertas, cfg_rec):
        self.db = db
        self.args = (engine, galeria, acesso, alertas, cfg_rec)
        self.workers: dict[int, CameraWorker] = {}
        self._lock = threading.Lock()

    def sincronizar(self):
        """Liga/desliga/reinicia threads conforme as câmeras cadastradas."""
        cams = {r["id"]: dict(r) for r in self.db.query("SELECT * FROM cameras WHERE ativo=1")}
        with self._lock:
            for cid, w in list(self.workers.items()):
                if cid not in cams or cams[cid] != w.camera:
                    w.parar()
                    del self.workers[cid]
            for cid, cam in cams.items():
                if cid not in self.workers:
                    w = CameraWorker(cam, *self.args)
                    w.start()
                    self.workers[cid] = w

    def worker(self, cid: int) -> CameraWorker | None:
        return self.workers.get(cid)

    def parar_todos(self):
        with self._lock:
            for w in self.workers.values():
                w.parar()
