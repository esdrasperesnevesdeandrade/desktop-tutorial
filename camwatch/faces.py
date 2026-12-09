"""Detecção e reconhecimento facial com os modelos gratuitos do OpenCV (YuNet + SFace).

Roda em CPU comum. Nenhuma imagem sai do computador.
"""
from __future__ import annotations

import threading
import urllib.request
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np

MODELOS = {
    "yunet.onnx": "https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/"
    "face_detection_yunet/face_detection_yunet_2023mar.onnx",
    "sface.onnx": "https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/"
    "face_recognition_sface/face_recognition_sface_2021dec.onnx",
}


def baixar_modelos(pasta: Path, log=print) -> None:
    pasta.mkdir(parents=True, exist_ok=True)
    for nome, url in MODELOS.items():
        destino = pasta / nome
        if destino.exists() and destino.stat().st_size > 100_000:
            continue
        log(f"Baixando modelo {nome} ...")
        tmp = destino.with_suffix(".part")
        urllib.request.urlretrieve(url, tmp)
        if tmp.stat().st_size < 100_000:
            tmp.unlink()
            raise RuntimeError(f"Download de {nome} falhou (arquivo inválido). Verifique a internet.")
        tmp.replace(destino)


@dataclass
class Rosto:
    caixa: tuple[int, int, int, int]  # x, y, largura, altura
    confianca: float
    embedding: np.ndarray            # vetor normalizado (128)
    recorte: np.ndarray              # rosto alinhado 112x112 (BGR)


class FaceEngine:
    """Um motor por thread (os objetos do OpenCV não são compartilháveis entre threads)."""

    def __init__(self, pasta_modelos: Path, tamanho_minimo: int = 60):
        self.pasta = Path(pasta_modelos)
        self.tamanho_minimo = tamanho_minimo
        self._local = threading.local()

    def _modelos(self):
        if not hasattr(self._local, "det"):
            baixar_modelos(self.pasta)
            self._local.det = cv2.FaceDetectorYN.create(
                str(self.pasta / "yunet.onnx"), "", (320, 320), 0.8, 0.3, 5000
            )
            self._local.rec = cv2.FaceRecognizerSF.create(str(self.pasta / "sface.onnx"), "")
        return self._local.det, self._local.rec

    def rostos(self, imagem: np.ndarray) -> list[Rosto]:
        det, rec = self._modelos()
        h, w = imagem.shape[:2]
        det.setInputSize((w, h))
        _, faces = det.detect(imagem)
        saida: list[Rosto] = []
        if faces is None:
            return saida
        for f in faces:
            x, y, fw, fh = (int(v) for v in f[:4])
            if min(fw, fh) < self.tamanho_minimo:
                continue
            alinhado = rec.alignCrop(imagem, f)
            emb = rec.feature(alinhado).flatten().astype(np.float32)
            emb /= np.linalg.norm(emb) + 1e-9
            saida.append(Rosto((x, y, fw, fh), float(f[-1]), emb, alinhado))
        saida.sort(key=lambda r: r.caixa[2] * r.caixa[3], reverse=True)
        return saida

    def maior_rosto(self, imagem: np.ndarray) -> Rosto | None:
        r = self.rostos(imagem)
        return r[0] if r else None


class Galeria:
    """Rostos cadastrados, em memória, para comparação rápida."""

    def __init__(self):
        self._lock = threading.Lock()
        self._mat = np.zeros((0, 128), dtype=np.float32)
        self._ids: np.ndarray = np.zeros(0, dtype=np.int64)

    def carregar(self, db) -> None:
        rows = db.query(
            "SELECT r.pessoa_id, r.embedding FROM rostos r JOIN pessoas p ON p.id = r.pessoa_id "
            "WHERE p.ativo = 1"
        )
        mat = np.array([np.frombuffer(r["embedding"], dtype=np.float32) for r in rows],
                       dtype=np.float32).reshape(-1, 128)
        ids = np.array([r["pessoa_id"] for r in rows], dtype=np.int64)
        with self._lock:
            self._mat, self._ids = mat, ids

    def __len__(self):
        return len(self._ids)

    def identificar(self, emb: np.ndarray) -> tuple[int | None, float]:
        """Retorna (pessoa_id, similaridade) do mais parecido."""
        with self._lock:
            if len(self._ids) == 0:
                return None, 0.0
            sims = self._mat @ emb
            i = int(np.argmax(sims))
            return int(self._ids[i]), float(sims[i])
