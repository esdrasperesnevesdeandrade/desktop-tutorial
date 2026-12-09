"""Banco de dados SQLite (um arquivo, sem servidor)."""
from __future__ import annotations

import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY,
    login TEXT UNIQUE NOT NULL,
    nome TEXT NOT NULL,
    senha_hash TEXT NOT NULL,
    perfil TEXT NOT NULL DEFAULT 'gestao',   -- admin | gestao | recepcao | seguranca
    ativo INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS pessoas (
    id INTEGER PRIMARY KEY,
    nome TEXT NOT NULL,
    tipo TEXT NOT NULL DEFAULT 'funcionario', -- funcionario | visitante | acompanhante
    matricula TEXT,
    setor TEXT,
    cargo TEXT,
    documento TEXT,
    observacao TEXT,
    ativo INTEGER NOT NULL DEFAULT 1,
    criado_em TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS rostos (
    id INTEGER PRIMARY KEY,
    pessoa_id INTEGER NOT NULL REFERENCES pessoas(id) ON DELETE CASCADE,
    embedding BLOB NOT NULL,
    foto TEXT,
    criado_em TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS portarias (
    id INTEGER PRIMARY KEY,
    nome TEXT NOT NULL,
    permite_funcionarios INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS cameras (
    id INTEGER PRIMARY KEY,
    nome TEXT NOT NULL,
    url TEXT NOT NULL,
    portaria_id INTEGER REFERENCES portarias(id) ON DELETE SET NULL,
    funcao TEXT NOT NULL DEFAULT 'alternar', -- entrada | saida | alternar | monitoramento
    ativo INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS passagens (
    id INTEGER PRIMARY KEY,
    ts TEXT NOT NULL,
    camera_id INTEGER,
    portaria_id INTEGER,
    pessoa_id INTEGER REFERENCES pessoas(id) ON DELETE SET NULL,
    direcao TEXT,             -- entrada | saida
    similaridade REAL,
    foto TEXT,
    status TEXT NOT NULL,     -- confirmado | conferir | desconhecido | descartado
    obs TEXT
);
CREATE INDEX IF NOT EXISTS ix_passagens_ts ON passagens(ts);
CREATE INDEX IF NOT EXISTS ix_passagens_pessoa ON passagens(pessoa_id, ts);
CREATE TABLE IF NOT EXISTS alertas (
    id INTEGER PRIMARY KEY,
    ts TEXT NOT NULL,
    tipo TEXT NOT NULL,
    mensagem TEXT NOT NULL,
    foto TEXT,
    camera_id INTEGER,
    pessoa_id INTEGER,
    lido INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS configuracoes (
    chave TEXT PRIMARY KEY,
    valor TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS auditoria (
    id INTEGER PRIMARY KEY,
    ts TEXT NOT NULL,
    usuario TEXT,
    acao TEXT NOT NULL,
    detalhe TEXT
);
"""

TS_FMT = "%Y-%m-%d %H:%M:%S"


def agora() -> str:
    return datetime.now().strftime(TS_FMT)


def parse_ts(s: str | None) -> datetime | None:
    return datetime.strptime(s, TS_FMT) if s else None


class Database:
    def __init__(self, path: str | Path):
        self.path = str(path)
        self._lock = threading.RLock()
        with self.conn() as c:
            c.executescript(SCHEMA)

    @contextmanager
    def conn(self):
        # Uma conexão por operação: seguro entre as threads das câmeras e o site.
        with self._lock:
            c = sqlite3.connect(self.path, timeout=30)
            c.row_factory = sqlite3.Row
            c.execute("PRAGMA foreign_keys = ON")
            c.execute("PRAGMA journal_mode = WAL")
            try:
                yield c
                c.commit()
            finally:
                c.close()

    def query(self, sql: str, params=()) -> list[sqlite3.Row]:
        with self.conn() as c:
            return c.execute(sql, params).fetchall()

    def one(self, sql: str, params=()) -> sqlite3.Row | None:
        with self.conn() as c:
            return c.execute(sql, params).fetchone()

    def execute(self, sql: str, params=()) -> int:
        with self.conn() as c:
            cur = c.execute(sql, params)
            return cur.lastrowid

    def conf(self, chave: str, padrao=None):
        import json
        r = self.one("SELECT valor FROM configuracoes WHERE chave=?", (chave,))
        return json.loads(r["valor"]) if r else padrao

    def salvar_conf(self, chave: str, valor) -> None:
        import json
        self.execute("INSERT INTO configuracoes (chave, valor) VALUES (?,?) "
                     "ON CONFLICT(chave) DO UPDATE SET valor=excluded.valor",
                     (chave, json.dumps(valor, ensure_ascii=False)))

    def auditar(self, usuario: str | None, acao: str, detalhe: str = "") -> None:
        self.execute(
            "INSERT INTO auditoria (ts, usuario, acao, detalhe) VALUES (?,?,?,?)",
            (agora(), usuario, acao, detalhe),
        )
