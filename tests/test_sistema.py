"""Teste de ponta a ponta com vídeo sintético (sem câmera real).

Rodar:  python -m pytest -q tests   (ou)   python tests/test_sistema.py
Precisa de duas fotos de rosto de pessoas diferentes em tests/rostos/a.jpg e tests/rostos/b.jpg
(ou defina CAMWATCH_ROSTOS=pasta). Se não houver, o teste é pulado.
"""
from __future__ import annotations

import os
import re
import sys
import tempfile
import time
from pathlib import Path

import cv2
import numpy as np

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))

PASTA_ROSTOS = Path(os.environ.get("CAMWATCH_ROSTOS", RAIZ / "tests" / "rostos"))


def _video(caminho: Path, a: np.ndarray, b: np.ndarray):
    """Vídeo de ~6s: rosto A, vazio, rosto B, vazio."""
    w, h, fps = 960, 540, 10
    vw = cv2.VideoWriter(str(caminho), cv2.VideoWriter_fourcc(*"MJPG"), fps, (w, h))
    vw.set(cv2.VIDEOWRITER_PROP_QUALITY, 95)
    def quadro(img=None):
        f = np.full((h, w, 3), 90, np.uint8)
        if img is not None:
            im = cv2.resize(img, (300, int(300 * img.shape[0] / img.shape[1])))
            y, x = (h - im.shape[0]) // 2, (w - im.shape[1]) // 2
            f[y:y + im.shape[0], x:x + im.shape[1]] = im
        return f
    for img, n in ((a, 15), (None, 15), (b, 15), (None, 15)):
        for _ in range(n):
            vw.write(quadro(img))
    vw.release()


def _recortar_rosto(img: np.ndarray) -> np.ndarray:
    """Recorta o rosto com margem (para o rosto ocupar boa parte do quadro)."""
    from camwatch.faces import FaceEngine
    modelos = os.environ.get("CAMWATCH_MODELOS")
    eng = FaceEngine(Path(modelos) if modelos else Path(tempfile.mkdtemp()), tamanho_minimo=10)
    r = eng.maior_rosto(img)
    x, y, w, h = r.caixa
    m = int(max(w, h) * 0.8)
    return img[max(0, y - m):y + h + m, max(0, x - m):x + w + m]


def test_ponta_a_ponta():
    fa, fb = PASTA_ROSTOS / "a.jpg", PASTA_ROSTOS / "b.jpg"
    if not (fa.exists() and fb.exists()):
        import pytest
        pytest.skip("Sem fotos de teste em tests/rostos/")
    a, b = cv2.imread(str(fa)), cv2.imread(str(fb))
    b = _recortar_rosto(b)
    tmp = Path(tempfile.mkdtemp())
    modelos = os.environ.get("CAMWATCH_MODELOS")
    (tmp / "config.yaml").write_text(f"""
hospital: {{nome: "Hospital Teste"}}
data_dir: {tmp / 'dados'}
reconhecimento: {{intervalo_mesma_passagem_s: 3, analisar_a_cada_ms: 100}}
""", encoding="utf-8")
    from camwatch.config import Config
    cfg = Config(tmp / "config.yaml")
    if modelos:
        for n in ("yunet.onnx", "sface.onnx"):
            (cfg.models_dir / n).write_bytes(Path(modelos, n).read_bytes())
    from camwatch.app import Sistema
    from camwatch.web import criar_site
    sis = Sistema(cfg)
    site = criar_site(sis)
    site.testing = True
    c = site.test_client()

    def csrf():
        with c.session_transaction() as s:
            return s.get("csrf", "")

    # primeiro acesso e login
    c.get("/login")
    r = c.post("/primeiro-acesso", data={"nome": "Admin", "login": "admin", "senha": "senha12345", "csrf": csrf()})
    assert r.status_code == 302
    r = c.post("/login", data={"login": "admin", "senha": "senha12345", "csrf": csrf()})
    assert r.status_code == 302 and r.headers["Location"] == "/"

    # portaria de funcionários e funcionário com foto
    c.post("/cameras", data={"acao": "portaria", "nome": "Funcionários", "permite_funcionarios": "on", "csrf": csrf()})
    c.post("/cameras", data={"acao": "portaria", "nome": "Recepção", "csrf": csrf()})
    r = c.post("/pessoas/nova", data={"nome": "Maria Teste", "tipo": "funcionario", "matricula": "123",
                                      "setor": "UTI", "csrf": csrf()})
    pid = int(re.search(r"/pessoas/(\d+)", r.headers["Location"]).group(1))
    _, jpg = cv2.imencode(".jpg", a)
    import io
    r = c.post(f"/pessoas/{pid}/fotos", data={"fotos": (io.BytesIO(jpg.tobytes()), "a.jpg"), "csrf": csrf()},
               content_type="multipart/form-data")
    assert len(sis.galeria) == 1, "rosto não cadastrado"

    # câmera = vídeo sintético na portaria de funcionários
    video = tmp / "portaria.avi"
    _video(video, a, b)
    c.post("/cameras", data={"acao": "camera", "nome": "Portaria 1", "url": str(video), "portaria_id": "1",
                             "funcao": "alternar", "csrf": csrf()})

    # espera o vídeo rodar algumas voltas
    fim = time.time() + 40
    while time.time() < fim:
        n = sis.db.one("SELECT COUNT(*) n FROM passagens WHERE pessoa_id=?", (pid,))["n"]
        if n >= 2:
            break
        time.sleep(0.5)
    sis.parar()

    passagens = sis.db.query("SELECT * FROM passagens ORDER BY id")
    for p in passagens:
        print(dict(p))
    minhas = [p for p in passagens if p["pessoa_id"] == pid]
    assert len(minhas) >= 2, "funcionária não foi reconhecida duas vezes"
    assert minhas[0]["direcao"] == "entrada" and minhas[1]["direcao"] == "saida"
    assert any(p["status"] == "desconhecido" for p in passagens), "desconhecido não registrado"
    assert sis.db.one("SELECT COUNT(*) n FROM alertas WHERE tipo='desconhecido'")["n"] >= 1

    # telas abrem
    for url in ["/", "/dentro", "/pessoas", f"/pessoas/{pid}", "/passagens", "/conferir", "/jornada",
                "/alertas", "/cameras", "/usuarios", "/auditoria", "/api/status", "/jornada.csv", "/tela"]:
        r = c.get(url)
        assert r.status_code == 200, (url, r.status_code)
    csvtxt = c.get("/jornada.csv").data.decode("utf-8-sig")
    assert "Maria Teste" in csvtxt
    print(csvtxt)

    # sem login não entra
    c2 = site.test_client()
    assert c2.get("/jornada").status_code == 302
    assert c2.get("/foto/fotos/1/x.jpg").status_code == 302


if __name__ == "__main__":
    test_ponta_a_ponta()
    print("OK")
