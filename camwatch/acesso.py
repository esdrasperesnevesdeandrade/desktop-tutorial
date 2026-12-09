"""Regras de entrada/saída, permanência na unidade e jornada."""
from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from pathlib import Path

import cv2
import numpy as np

from .alertas import Alertas
from .db import TS_FMT, Database, agora, parse_ts

log = logging.getLogger("camwatch.acesso")


@dataclass
class Permanencia:
    pessoa_id: int
    entrada: datetime | None
    saida: datetime | None
    entrada_portaria: str | None = None
    saida_portaria: str | None = None
    situacao: str = "fechada"  # fechada | dentro | sem_saida | sem_entrada

    @property
    def horas(self) -> float | None:
        if self.entrada and self.saida:
            return (self.saida - self.entrada).total_seconds() / 3600
        if self.situacao == "dentro" and self.entrada:
            return (datetime.now() - self.entrada).total_seconds() / 3600
        return None


def formatar_horas(h: float | None) -> str:
    if h is None:
        return "—"
    m = int(round(h * 60))
    return f"{m // 60}h{m % 60:02d}"


class ControleAcesso:
    def __init__(self, db: Database, cfg, alertas: Alertas):
        self.db = db
        self.cfg = cfg
        self.alertas = alertas
        self.data_dir: Path = cfg.data_dir

    # ------------------------------------------------------------------ fotos
    def salvar_foto(self, imagem: np.ndarray, prefixo: str) -> str:
        dia = datetime.now().strftime("%Y-%m-%d")
        pasta = self.data_dir / "eventos" / dia
        pasta.mkdir(parents=True, exist_ok=True)
        nome = f"{prefixo}_{datetime.now().strftime('%H%M%S_%f')}.jpg"
        cv2.imwrite(str(pasta / nome), imagem, [cv2.IMWRITE_JPEG_QUALITY, 85])
        return f"eventos/{dia}/{nome}"

    # ------------------------------------------------------------ passagens
    def _ultima_confirmada(self, pessoa_id: int, antes_de: str | None = None):
        sql = ("SELECT * FROM passagens WHERE pessoa_id=? AND status='confirmado' AND direcao IS NOT NULL")
        params: list = [pessoa_id]
        if antes_de:
            sql += " AND ts < ?"
            params.append(antes_de)
        return self.db.one(sql + " ORDER BY ts DESC, id DESC LIMIT 1", params)

    def _direcao(self, camera, pessoa_id: int | None, ts: str) -> str | None:
        funcao = camera["funcao"] if camera else "alternar"
        if funcao in ("entrada", "saida"):
            return funcao
        if pessoa_id is None:
            return None
        ultima = self._ultima_confirmada(pessoa_id, ts)
        if ultima is None or ultima["direcao"] == "saida":
            return "entrada"
        # Se a última entrada foi há muito tempo, a saída se perdeu: é uma nova entrada.
        limite = timedelta(hours=float(self.cfg["jornada"]["alerta_permanencia_horas"]) * 2)
        if parse_ts(ts) - parse_ts(ultima["ts"]) > limite:
            return "entrada"
        return "saida"

    def registrar(self, camera, pessoa_id: int | None, similaridade: float,
                  status: str, foto: str | None) -> int | None:
        """Registra uma passagem vinda de uma câmera. Retorna o id (ou None se duplicada)."""
        ts = agora()
        portaria_id = camera["portaria_id"] if camera else None

        # A mesma pessoa vista por outra câmera da mesma portaria logo em seguida = mesma passagem.
        if pessoa_id is not None and portaria_id is not None:
            janela = (datetime.now() - timedelta(
                seconds=float(self.cfg["reconhecimento"]["intervalo_mesma_passagem_s"]))).strftime(TS_FMT)
            dup = self.db.one(
                "SELECT id FROM passagens WHERE pessoa_id=? AND portaria_id=? AND ts>=? "
                "AND status IN ('confirmado','conferir') LIMIT 1",
                (pessoa_id, portaria_id, janela))
            if dup:
                return None

        direcao = self._direcao(camera, pessoa_id, ts) if status == "confirmado" else (
            camera["funcao"] if camera and camera["funcao"] in ("entrada", "saida") else None)
        pid = self.db.execute(
            "INSERT INTO passagens (ts, camera_id, portaria_id, pessoa_id, direcao, similaridade, foto, status) "
            "VALUES (?,?,?,?,?,?,?,?)",
            (ts, camera["id"] if camera else None, portaria_id, pessoa_id, direcao,
             round(similaridade, 3), foto, status))
        self._verificar_regras(pid)
        return pid

    def _verificar_regras(self, passagem_id: int) -> None:
        p = self.db.one(
            "SELECT pa.*, pe.nome AS pessoa_nome, pe.tipo AS pessoa_tipo, po.nome AS portaria_nome, "
            "po.permite_funcionarios FROM passagens pa "
            "LEFT JOIN pessoas pe ON pe.id = pa.pessoa_id "
            "LEFT JOIN portarias po ON po.id = pa.portaria_id WHERE pa.id=?", (passagem_id,))
        if p is None or p["portaria_id"] is None:
            return
        if (p["status"] == "confirmado" and p["pessoa_tipo"] == "funcionario"
                and not p["permite_funcionarios"]):
            self.alertas.disparar(
                "portaria_nao_autorizada",
                f"Funcionário {p['pessoa_nome']} passou pela portaria \"{p['portaria_nome']}\", "
                f"que não é a portaria de funcionários ({p['ts'][11:16]}).",
                p["foto"], p["camera_id"], p["pessoa_id"])
        if (p["status"] == "desconhecido" and p["permite_funcionarios"]
                and self.cfg["jornada"]["alerta_desconhecido_portaria_funcionarios"]):
            self.alertas.disparar(
                "desconhecido",
                f"Pessoa NÃO cadastrada na portaria \"{p['portaria_nome']}\" ({p['ts'][11:16]}).",
                p["foto"], p["camera_id"], None)

    # ------------------------------------------------- ações da tela Conferir
    def confirmar(self, passagem_id: int, pessoa_id: int, usuario: str) -> None:
        p = self.db.one("SELECT pa.*, c.funcao FROM passagens pa LEFT JOIN cameras c ON c.id=pa.camera_id "
                        "WHERE pa.id=?", (passagem_id,))
        if p is None:
            return
        cam = {"funcao": p["funcao"] or "alternar"}
        direcao = self._direcao(cam, pessoa_id, p["ts"])
        self.db.execute("UPDATE passagens SET pessoa_id=?, status='confirmado', direcao=?, obs=? WHERE id=?",
                        (pessoa_id, direcao, f"confirmado por {usuario}", passagem_id))
        self.db.auditar(usuario, "confirmar_passagem", f"passagem={passagem_id} pessoa={pessoa_id}")
        self._verificar_regras(passagem_id)

    def descartar(self, passagem_id: int, usuario: str) -> None:
        self.db.execute("UPDATE passagens SET status='descartado', obs=? WHERE id=?",
                        (f"descartado por {usuario}", passagem_id))
        self.db.auditar(usuario, "descartar_passagem", f"passagem={passagem_id}")

    def registro_manual(self, pessoa_id: int, direcao: str, ts: str, usuario: str, motivo: str) -> int:
        pid = self.db.execute(
            "INSERT INTO passagens (ts, pessoa_id, direcao, status, obs) VALUES (?,?,?,'confirmado',?)",
            (ts, pessoa_id, direcao, f"manual por {usuario}: {motivo}"))
        self.db.auditar(usuario, "registro_manual", f"pessoa={pessoa_id} {direcao} {ts} {motivo}")
        return pid

    # -------------------------------------------------------- permanências
    def permanencias(self, pessoa_id: int, inicio: date, fim: date) -> list[Permanencia]:
        """Junta entradas e saídas confirmadas em permanências (entrada → saída)."""
        # Olha 2 dias antes para pegar quem entrou antes do período e saiu dentro dele.
        ini = datetime.combine(inicio - timedelta(days=2), datetime.min.time()).strftime(TS_FMT)
        fi = datetime.combine(fim + timedelta(days=1), datetime.min.time()).strftime(TS_FMT)
        rows = self.db.query(
            "SELECT pa.ts, pa.direcao, po.nome AS portaria FROM passagens pa "
            "LEFT JOIN portarias po ON po.id = pa.portaria_id "
            "WHERE pa.pessoa_id=? AND pa.status='confirmado' AND pa.direcao IS NOT NULL "
            "AND pa.ts>=? AND pa.ts<? ORDER BY pa.ts, pa.id", (pessoa_id, ini, fi))
        limite = timedelta(hours=float(self.cfg["jornada"]["alerta_permanencia_horas"]) * 2)
        out: list[Permanencia] = []
        aberta: Permanencia | None = None
        for r in rows:
            ts = parse_ts(r["ts"])
            if r["direcao"] == "entrada":
                if aberta:
                    aberta.situacao = "sem_saida"
                    out.append(aberta)
                aberta = Permanencia(pessoa_id, ts, None, r["portaria"], situacao="dentro")
            else:
                if aberta and ts - aberta.entrada <= limite:
                    aberta.saida, aberta.saida_portaria, aberta.situacao = ts, r["portaria"], "fechada"
                    out.append(aberta)
                else:
                    if aberta:
                        aberta.situacao = "sem_saida"
                        out.append(aberta)
                    out.append(Permanencia(pessoa_id, None, ts, None, r["portaria"], "sem_entrada"))
                aberta = None
        if aberta:
            if datetime.now() - aberta.entrada > limite:
                aberta.situacao = "sem_saida"
            out.append(aberta)
        # Fica só com o que pertence ao período (pela data de entrada, ou de saída se faltar a entrada).
        def dia(p: Permanencia) -> date:
            return (p.entrada or p.saida).date()
        return [p for p in out if inicio <= dia(p) <= fim]

    def dentro_agora(self) -> list[dict]:
        """Pessoas cuja última passagem confirmada foi uma entrada (recente)."""
        limite = (datetime.now() - timedelta(
            hours=float(self.cfg["jornada"]["alerta_permanencia_horas"]) * 2)).strftime(TS_FMT)
        rows = self.db.query(
            "SELECT pe.id, pe.nome, pe.tipo, pe.setor, pe.matricula, ult.ts, ult.direcao, ult.foto "
            "FROM pessoas pe JOIN passagens ult ON ult.id = ("
            "  SELECT id FROM passagens WHERE pessoa_id = pe.id AND status='confirmado' "
            "  AND direcao IS NOT NULL ORDER BY ts DESC, id DESC LIMIT 1) "
            "WHERE ult.direcao='entrada' AND ult.ts >= ? ORDER BY ult.ts", (limite,))
        out = []
        for r in rows:
            d = dict(r)
            d["horas"] = (datetime.now() - parse_ts(r["ts"])).total_seconds() / 3600
            out.append(d)
        return out

    def verificar_permanencia_longa(self) -> None:
        """Chamada periodicamente: alerta quem está dentro há tempo demais (1 alerta por entrada)."""
        horas = float(self.cfg["jornada"]["alerta_permanencia_horas"])
        for p in self.dentro_agora():
            if p["tipo"] != "funcionario" or p["horas"] < horas:
                continue
            ja = self.db.one("SELECT id FROM alertas WHERE tipo='permanencia_longa' AND pessoa_id=? AND ts>=?",
                             (p["id"], p["ts"]))
            if not ja:
                self.alertas.disparar(
                    "permanencia_longa",
                    f"{p['nome']} está na unidade há {formatar_horas(p['horas'])} "
                    f"(entrada {p['ts'][8:10]}/{p['ts'][5:7]} {p['ts'][11:16]}) sem saída registrada.",
                    p["foto"], None, p["id"])

    def relatorio_jornada(self, inicio: date, fim: date, setor: str | None = None) -> list[dict]:
        sql = "SELECT * FROM pessoas WHERE tipo='funcionario' AND ativo=1"
        params: list = []
        if setor:
            sql += " AND setor=?"
            params.append(setor)
        linhas = []
        for pe in self.db.query(sql + " ORDER BY nome", params):
            perms = self.permanencias(pe["id"], inicio, fim)
            total = sum(p.horas or 0 for p in perms if p.situacao == "fechada")
            dias = len({p.entrada.date() for p in perms if p.entrada})
            pendencias = sum(1 for p in perms if p.situacao in ("sem_saida", "sem_entrada"))
            linhas.append({"pessoa": dict(pe), "permanencias": perms, "total_horas": total,
                           "dias": dias, "pendencias": pendencias})
        return linhas

    # -------------------------------------------------------------- limpeza
    def limpar_antigos(self) -> None:
        """LGPD: apaga fotos de eventos e desconhecidos mais antigos que o configurado."""
        priv = self.cfg["privacidade"]
        corte_ev = (datetime.now() - timedelta(days=int(priv["dias_guardar_fotos_eventos"]))).strftime(TS_FMT)
        corte_desc = (datetime.now() - timedelta(days=int(priv["dias_guardar_desconhecidos"]))).strftime(TS_FMT)
        for r in self.db.query(
                "SELECT id, foto FROM passagens WHERE foto IS NOT NULL AND "
                "(ts < ? OR (status IN ('desconhecido','descartado') AND ts < ?))", (corte_ev, corte_desc)):
            f = self.data_dir / r["foto"]
            if f.exists():
                f.unlink()
            self.db.execute("UPDATE passagens SET foto=NULL WHERE id=?", (r["id"],))
        self.db.execute("DELETE FROM passagens WHERE status IN ('desconhecido','descartado') AND ts < ?",
                        (corte_desc,))
        for r in self.db.query("SELECT id, foto FROM alertas WHERE foto IS NOT NULL AND ts < ?", (corte_ev,)):
            self.db.execute("UPDATE alertas SET foto=NULL WHERE id=?", (r["id"],))
