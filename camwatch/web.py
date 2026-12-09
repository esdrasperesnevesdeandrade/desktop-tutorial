"""Site do sistema (painel, telas de monitoramento, cadastros e relatórios)."""
from __future__ import annotations

import csv
import io
import re
import secrets
import threading
import time
from datetime import date, datetime, timedelta
from functools import wraps
from pathlib import Path

import cv2
import numpy as np
from flask import (Flask, Response, abort, flash, g, jsonify, redirect, render_template, request,
                   send_from_directory, session, url_for)
from werkzeug.security import check_password_hash, generate_password_hash

from . import descoberta
from .acesso import formatar_horas
from .alertas import TIPOS_ALERTA
from .app import Sistema
from .db import agora

PERFIS = {
    "admin": "Administrador",
    "gestao": "Gestão",
    "recepcao": "Recepção",
    "seguranca": "Segurança",
}
TIPOS = {"funcionario": "Funcionário", "visitante": "Visitante", "acompanhante": "Acompanhante"}
FUNCOES = {"entrada": "Só entrada", "saida": "Só saída",
           "alternar": "Entrada e saída (alterna)", "monitoramento": "Só monitoramento (sem reconhecimento)"}


def _chave_secreta(sis: Sistema) -> str:
    chave = sis.cfg["web"].get("secret_key")
    if chave:
        return chave
    arq = sis.cfg.data_dir / "secret.key"
    if not arq.exists():
        arq.write_text(secrets.token_hex(32))
    return arq.read_text().strip()


def criar_site(sis: Sistema) -> Flask:
    app = Flask(__name__)
    app.secret_key = _chave_secreta(sis)
    app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax",
                      PERMANENT_SESSION_LIFETIME=timedelta(hours=12),
                      MAX_CONTENT_LENGTH=20 * 1024 * 1024)
    db = sis.db
    estado_descoberta: dict = {"rodando": False, "log": [], "resultado": []}

    # ------------------------------------------------------------ utilidades
    @app.template_filter("dt")
    def _dt(ts):
        if not ts:
            return "—"
        return f"{ts[8:10]}/{ts[5:7]} {ts[11:16]}" if isinstance(ts, str) else ts.strftime("%d/%m %H:%M")

    @app.template_filter("horas")
    def _horas(h):
        return formatar_horas(h)

    @app.context_processor
    def _contexto():
        return {"hospital": sis.cfg["hospital"], "usuario": g.get("usuario"), "PERFIS": PERFIS,
                "TIPOS": TIPOS, "FUNCOES": FUNCOES, "csrf": session.get("csrf", ""),
                "n_conferir": db.one("SELECT COUNT(*) n FROM passagens WHERE status='conferir'")["n"]
                if g.get("usuario") else 0,
                "n_alertas": db.one("SELECT COUNT(*) n FROM alertas WHERE lido=0")["n"]
                if g.get("usuario") else 0}

    @app.before_request
    def _antes():
        g.usuario = None
        uid = session.get("uid")
        if uid:
            u = db.one("SELECT * FROM usuarios WHERE id=? AND ativo=1", (uid,))
            g.usuario = dict(u) if u else None
        if "csrf" not in session:
            session["csrf"] = secrets.token_hex(16)
        if request.method == "POST" and request.form.get("csrf") != session["csrf"]:
            abort(400, "Formulário expirado. Volte e tente de novo.")

    def requer(*perfis):
        def deco(f):
            @wraps(f)
            def inner(*a, **kw):
                if not g.usuario:
                    return redirect(url_for("login", proximo=request.path))
                if perfis and g.usuario["perfil"] not in perfis and g.usuario["perfil"] != "admin":
                    abort(403)
                return f(*a, **kw)
            return inner
        return deco

    def quem():
        return g.usuario["login"] if g.usuario else None

    # ---------------------------------------------------------------- login
    @app.route("/login", methods=["GET", "POST"])
    def login():
        if db.one("SELECT COUNT(*) n FROM usuarios")["n"] == 0:
            return redirect(url_for("primeiro_acesso"))
        if request.method == "POST":
            u = db.one("SELECT * FROM usuarios WHERE login=? AND ativo=1", (request.form["login"].strip(),))
            if u and check_password_hash(u["senha_hash"], request.form["senha"]):
                session.clear()
                session.permanent = True
                session["uid"] = u["id"]
                session["csrf"] = secrets.token_hex(16)
                db.auditar(u["login"], "login", request.remote_addr or "")
                proximo = request.args.get("proximo", "/")
                return redirect(proximo if proximo.startswith("/") else "/")
            db.auditar(request.form.get("login"), "login_falhou", request.remote_addr or "")
            time.sleep(1)
            flash("Usuário ou senha inválidos.", "erro")
        return render_template("login.html")

    @app.route("/primeiro-acesso", methods=["GET", "POST"])
    def primeiro_acesso():
        if db.one("SELECT COUNT(*) n FROM usuarios")["n"] > 0:
            return redirect(url_for("login"))
        if request.method == "POST":
            f = request.form
            if len(f["senha"]) < 8:
                flash("A senha precisa ter pelo menos 8 caracteres.", "erro")
            else:
                db.execute("INSERT INTO usuarios (login, nome, senha_hash, perfil) VALUES (?,?,?,'admin')",
                           (f["login"].strip(), f["nome"].strip(), generate_password_hash(f["senha"])))
                db.auditar(f["login"], "criou_admin_inicial")
                flash("Administrador criado. Faça login.", "ok")
                return redirect(url_for("login"))
        return render_template("primeiro_acesso.html")

    @app.route("/sair")
    def sair():
        db.auditar(quem(), "logout")
        session.clear()
        return redirect(url_for("login"))

    # --------------------------------------------------------------- painel
    def _status():
        dentro = sis.acesso.dentro_agora()
        cams = []
        for c in db.query("SELECT c.*, p.nome AS portaria FROM cameras c "
                          "LEFT JOIN portarias p ON p.id=c.portaria_id ORDER BY c.nome"):
            w = sis.cameras.worker(c["id"])
            cams.append({"id": c["id"], "nome": c["nome"], "portaria": c["portaria"], "ativo": c["ativo"],
                         "online": bool(w and w.online)})
        passagens = [dict(r) for r in db.query(
            "SELECT pa.id, pa.ts, pa.direcao, pa.status, pa.foto, pa.similaridade, pe.nome, pe.tipo, "
            "po.nome AS portaria FROM passagens pa LEFT JOIN pessoas pe ON pe.id=pa.pessoa_id "
            "LEFT JOIN portarias po ON po.id=pa.portaria_id WHERE pa.status!='descartado' "
            "ORDER BY pa.ts DESC, pa.id DESC LIMIT 15")]
        alertas = [dict(r) for r in db.query("SELECT * FROM alertas ORDER BY ts DESC, id DESC LIMIT 10")]
        contagem = {t: sum(1 for d in dentro if d["tipo"] == t) for t in TIPOS}
        return {"dentro": dentro, "cameras": cams, "passagens": passagens, "alertas": alertas,
                "contagem": contagem, "agora": agora()}

    @app.route("/")
    @requer()
    def painel():
        return render_template("painel.html", **_status())

    @app.route("/tela")
    @requer()
    def tela():
        """Tela de monitoramento para TV/monitor da central (atualiza sozinha)."""
        db.auditar(quem(), "abriu_tela_monitoramento")
        return render_template("tela.html", **_status())

    @app.route("/api/status")
    @requer()
    def api_status():
        s = _status()
        for d in s["dentro"]:
            d["horas_txt"] = formatar_horas(d["horas"])
        return jsonify(s)

    # ---------------------------------------------------------------- vídeo
    @app.route("/video/<int:cid>")
    @requer("seguranca", "gestao", "recepcao")
    def video(cid):
        w = sis.cameras.worker(cid)
        if not w:
            abort(404)
        db.auditar(quem(), "viu_camera", str(cid))

        def gerar():
            ultimo = None
            fim = time.time() + 4 * 3600
            while time.time() < fim:
                jpg = w.jpeg()
                if jpg is not None and jpg is not ultimo:
                    ultimo = jpg
                    yield b"--frame\r\nContent-Type: image/jpeg\r\n\r\n" + jpg + b"\r\n"
                time.sleep(0.15)
        return Response(gerar(), mimetype="multipart/x-mixed-replace; boundary=frame")

    @app.route("/foto/<path:caminho>")
    @requer()
    def foto(caminho):
        if not (caminho.startswith("eventos/") or caminho.startswith("fotos/")):
            abort(404)
        return send_from_directory(sis.cfg.data_dir, caminho, max_age=3600)

    # --------------------------------------------------------------- pessoas
    @app.route("/pessoas")
    @requer("gestao", "recepcao")
    def pessoas():
        tipo = request.args.get("tipo", "funcionario")
        busca = request.args.get("q", "").strip()
        sql = ("SELECT p.*, (SELECT COUNT(*) FROM rostos r WHERE r.pessoa_id=p.id) AS n_fotos, "
               "(SELECT foto FROM rostos r WHERE r.pessoa_id=p.id ORDER BY id LIMIT 1) AS foto "
               "FROM pessoas p WHERE tipo=?")
        params: list = [tipo]
        if busca:
            sql += " AND (nome LIKE ? OR matricula LIKE ? OR setor LIKE ?)"
            params += [f"%{busca}%"] * 3
        lista = db.query(sql + " ORDER BY ativo DESC, nome", params)
        return render_template("pessoas.html", lista=lista, tipo=tipo, busca=busca)

    @app.route("/pessoas/nova", methods=["GET", "POST"])
    @app.route("/pessoas/<int:pid>", methods=["GET", "POST"])
    @requer("gestao", "recepcao")
    def pessoa(pid=None):
        p = db.one("SELECT * FROM pessoas WHERE id=?", (pid,)) if pid else None
        if pid and not p:
            abort(404)
        if request.method == "POST":
            f = request.form
            dados = (f["nome"].strip(), f.get("tipo", "funcionario"), f.get("matricula", "").strip(),
                     f.get("setor", "").strip(), f.get("cargo", "").strip(), f.get("documento", "").strip(),
                     f.get("observacao", "").strip(), 1 if f.get("ativo", "1") == "1" else 0)
            if not dados[0]:
                flash("Informe o nome.", "erro")
            elif p:
                db.execute("UPDATE pessoas SET nome=?, tipo=?, matricula=?, setor=?, cargo=?, documento=?, "
                           "observacao=?, ativo=? WHERE id=?", (*dados, pid))
                db.auditar(quem(), "editou_pessoa", str(pid))
                sis.recarregar_galeria()
                flash("Dados salvos.", "ok")
                return redirect(url_for("pessoa", pid=pid))
            else:
                pid = db.execute("INSERT INTO pessoas (nome, tipo, matricula, setor, cargo, documento, "
                                 "observacao, ativo, criado_em) VALUES (?,?,?,?,?,?,?,?,?)", (*dados, agora()))
                db.auditar(quem(), "cadastrou_pessoa", str(pid))
                flash("Cadastrado. Agora adicione as fotos do rosto.", "ok")
                return redirect(url_for("pessoa", pid=pid))
        rostos = db.query("SELECT * FROM rostos WHERE pessoa_id=? ORDER BY id", (pid,)) if pid else []
        hoje = date.today()
        perms = sis.acesso.permanencias(pid, hoje - timedelta(days=30), hoje) if pid else []
        cams = db.query("SELECT id, nome FROM cameras WHERE ativo=1 ORDER BY nome")
        setores = [r["setor"] for r in db.query(
            "SELECT DISTINCT setor FROM pessoas WHERE setor IS NOT NULL AND setor!='' ORDER BY setor")]
        return render_template("pessoa.html", p=p, rostos=rostos, perms=list(reversed(perms)), cams=cams,
                               setores=setores, tipo_novo=request.args.get("tipo", "funcionario"))

    def _salvar_rosto(pid: int, imagem: np.ndarray) -> tuple[bool, str]:
        rosto = sis.engine.maior_rosto(imagem)
        if rosto is None:
            return False, "Nenhum rosto encontrado na imagem (precisa estar de frente, bem iluminado e nítido)."
        pasta = sis.cfg.data_dir / "fotos" / str(pid)
        pasta.mkdir(parents=True, exist_ok=True)
        nome = f"{datetime.now():%Y%m%d_%H%M%S_%f}.jpg"
        cv2.imwrite(str(pasta / nome), rosto.recorte)
        db.execute("INSERT INTO rostos (pessoa_id, embedding, foto, criado_em) VALUES (?,?,?,?)",
                   (pid, rosto.embedding.astype(np.float32).tobytes(), f"fotos/{pid}/{nome}", agora()))
        db.auditar(quem(), "adicionou_rosto", str(pid))
        sis.recarregar_galeria()
        return True, "Foto adicionada."

    @app.route("/pessoas/<int:pid>/fotos", methods=["POST"])
    @requer("gestao", "recepcao")
    def pessoa_fotos(pid):
        ok_n, erros = 0, []
        for arq in request.files.getlist("fotos"):
            dados = np.frombuffer(arq.read(), np.uint8)
            img = cv2.imdecode(dados, cv2.IMREAD_COLOR) if dados.size else None
            if img is None:
                erros.append(f"{arq.filename}: não é uma imagem válida.")
                continue
            ok, msg = _salvar_rosto(pid, img)
            ok_n += ok
            if not ok:
                erros.append(f"{arq.filename}: {msg}")
        if ok_n:
            flash(f"{ok_n} foto(s) adicionada(s).", "ok")
        for e in erros:
            flash(e, "erro")
        return redirect(url_for("pessoa", pid=pid))

    @app.route("/pessoas/<int:pid>/capturar", methods=["POST"])
    @requer("gestao", "recepcao")
    def pessoa_capturar(pid):
        """Captura o rosto de uma câmera ao vivo (a pessoa fica de frente para ela)."""
        w = sis.cameras.worker(int(request.form["camera_id"]))
        if not w or not w.online:
            flash("Câmera sem imagem no momento.", "erro")
            return redirect(url_for("pessoa", pid=pid))
        frame = w.frame_atual()
        ok, msg = _salvar_rosto(pid, frame) if frame is not None else (False, "Sem imagem.")
        flash(msg, "ok" if ok else "erro")
        return redirect(url_for("pessoa", pid=pid))

    @app.route("/pessoas/<int:pid>/webcam", methods=["POST"])
    @requer("gestao", "recepcao")
    def pessoa_webcam(pid):
        """Foto tirada pela webcam do navegador (recepção)."""
        dados = request.files.get("foto")
        img = cv2.imdecode(np.frombuffer(dados.read(), np.uint8), cv2.IMREAD_COLOR) if dados else None
        if img is None:
            return jsonify(ok=False, msg="Imagem inválida."), 400
        ok, msg = _salvar_rosto(pid, img)
        return jsonify(ok=ok, msg=msg)

    @app.route("/pessoas/<int:pid>/rostos/<int:rid>/apagar", methods=["POST"])
    @requer("gestao", "recepcao")
    def apagar_rosto(pid, rid):
        r = db.one("SELECT * FROM rostos WHERE id=? AND pessoa_id=?", (rid, pid))
        if r:
            if r["foto"]:
                (sis.cfg.data_dir / r["foto"]).unlink(missing_ok=True)
            db.execute("DELETE FROM rostos WHERE id=?", (rid,))
            db.auditar(quem(), "apagou_rosto", f"{pid}/{rid}")
            sis.recarregar_galeria()
        return redirect(url_for("pessoa", pid=pid))

    @app.route("/pessoas/<int:pid>/excluir", methods=["POST"])
    @requer("gestao")
    def excluir_pessoa(pid):
        """LGPD: exclui a pessoa e as fotos do rosto (passagens ficam anônimas)."""
        for r in db.query("SELECT foto FROM rostos WHERE pessoa_id=?", (pid,)):
            if r["foto"]:
                (sis.cfg.data_dir / r["foto"]).unlink(missing_ok=True)
        db.execute("DELETE FROM pessoas WHERE id=?", (pid,))
        db.auditar(quem(), "excluiu_pessoa", str(pid))
        sis.recarregar_galeria()
        flash("Cadastro e fotos excluídos.", "ok")
        return redirect(url_for("pessoas"))

    @app.route("/pessoas/<int:pid>/manual", methods=["POST"])
    @requer("gestao", "recepcao")
    def registro_manual(pid):
        f = request.form
        ts = f.get("ts", "").replace("T", " ")
        ts = (ts + ":00")[:19] if ts else agora()
        motivo = f.get("motivo", "").strip()
        if not motivo:
            flash("Informe o motivo do registro manual.", "erro")
        else:
            sis.acesso.registro_manual(pid, f["direcao"], ts, quem(), motivo)
            flash("Registro manual salvo.", "ok")
        return redirect(request.referrer or url_for("pessoa", pid=pid))

    # -------------------------------------------------- passagens e conferir
    @app.route("/passagens")
    @requer("gestao", "seguranca")
    def passagens():
        dia = request.args.get("dia", date.today().isoformat())
        status = request.args.get("status", "")
        sql = ("SELECT pa.*, pe.nome, pe.tipo, po.nome AS portaria, c.nome AS camera FROM passagens pa "
               "LEFT JOIN pessoas pe ON pe.id=pa.pessoa_id LEFT JOIN portarias po ON po.id=pa.portaria_id "
               "LEFT JOIN cameras c ON c.id=pa.camera_id WHERE substr(pa.ts,1,10)=?")
        params: list = [dia]
        if status:
            sql += " AND pa.status=?"
            params.append(status)
        lista = db.query(sql + " ORDER BY pa.ts DESC, pa.id DESC LIMIT 1000", params)
        return render_template("passagens.html", lista=lista, dia=dia, status=status)

    @app.route("/conferir")
    @requer("gestao")
    def conferir():
        lista = db.query(
            "SELECT pa.*, pe.nome AS sugestao, po.nome AS portaria FROM passagens pa "
            "LEFT JOIN pessoas pe ON pe.id=pa.pessoa_id LEFT JOIN portarias po ON po.id=pa.portaria_id "
            "WHERE pa.status='conferir' ORDER BY pa.ts DESC LIMIT 300")
        pessoas_ = db.query("SELECT id, nome, matricula FROM pessoas WHERE ativo=1 ORDER BY nome")
        return render_template("conferir.html", lista=lista, pessoas=pessoas_)

    @app.route("/conferir/<int:paid>", methods=["POST"])
    @requer("gestao")
    def conferir_acao(paid):
        if request.form.get("acao") == "descartar":
            sis.acesso.descartar(paid, quem())
        else:
            sis.acesso.confirmar(paid, int(request.form["pessoa_id"]), quem())
        return redirect(request.referrer or url_for("conferir"))

    # ---------------------------------------------------------- dentro agora
    @app.route("/dentro")
    @requer()
    def dentro():
        db.auditar(quem(), "viu_quem_esta_dentro")
        return render_template("dentro.html", dentro=sis.acesso.dentro_agora())

    # --------------------------------------------------------------- jornada
    def _periodo():
        hoje = date.today()
        ini = request.args.get("inicio") or hoje.replace(day=1).isoformat()
        fim = request.args.get("fim") or hoje.isoformat()
        return date.fromisoformat(ini), date.fromisoformat(fim)

    @app.route("/jornada")
    @requer("gestao")
    def jornada():
        ini, fim = _periodo()
        setor = request.args.get("setor") or None
        linhas = sis.acesso.relatorio_jornada(ini, fim, setor)
        setores = [r["setor"] for r in db.query(
            "SELECT DISTINCT setor FROM pessoas WHERE tipo='funcionario' AND setor!='' ORDER BY setor")]
        db.auditar(quem(), "viu_relatorio_jornada", f"{ini}..{fim} {setor or ''}")
        return render_template("jornada.html", linhas=linhas, inicio=ini, fim=fim, setor=setor,
                               setores=setores)

    @app.route("/jornada.csv")
    @requer("gestao")
    def jornada_csv():
        ini, fim = _periodo()
        setor = request.args.get("setor") or None
        saida = io.StringIO()
        w = csv.writer(saida, delimiter=";")
        w.writerow(["Nome", "Matrícula", "Setor", "Data", "Entrada", "Saída", "Horas", "Situação",
                    "Portaria entrada", "Portaria saída"])
        nomes_sit = {"fechada": "OK", "dentro": "Na unidade", "sem_saida": "Sem saída registrada",
                     "sem_entrada": "Sem entrada registrada"}
        for ln in sis.acesso.relatorio_jornada(ini, fim, setor):
            pe = ln["pessoa"]
            for p in ln["permanencias"]:
                ref = p.entrada or p.saida
                w.writerow([pe["nome"], pe["matricula"] or "", pe["setor"] or "", ref.strftime("%d/%m/%Y"),
                            p.entrada.strftime("%H:%M") if p.entrada else "",
                            p.saida.strftime("%d/%m %H:%M") if p.saida else "",
                            formatar_horas(p.horas) if p.situacao in ("fechada", "dentro") else "",
                            nomes_sit[p.situacao], p.entrada_portaria or "", p.saida_portaria or ""])
        db.auditar(quem(), "exportou_jornada", f"{ini}..{fim}")
        dados = "﻿" + saida.getvalue()  # BOM: Excel abre com acentos corretos
        return Response(dados, mimetype="text/csv", headers={
            "Content-Disposition": f"attachment; filename=jornada_{ini}_{fim}.csv"})

    # --------------------------------------------------------------- alertas
    @app.route("/alertas", methods=["GET", "POST"])
    @requer("gestao", "seguranca")
    def alertas():
        if request.method == "POST":
            if request.form.get("acao") == "testar":
                ok, msg = sis.alertas.testar_telegram()
                flash(msg, "ok" if ok else "erro")
            else:
                db.execute("UPDATE alertas SET lido=1 WHERE lido=0")
            return redirect(url_for("alertas"))
        lista = db.query("SELECT * FROM alertas ORDER BY ts DESC, id DESC LIMIT 300")
        return render_template("alertas.html", lista=lista, telegram=sis.alertas.telegram_ativo)

    # -------------------------------------------------------------- Telegram
    @app.route("/telegram", methods=["GET", "POST"])
    @requer("admin")
    def telegram():
        al = sis.alertas
        grupos = None
        if request.method == "POST":
            f = request.form
            acao = f.get("acao")
            if acao == "token":
                token = f.get("token", "").strip()
                ok, msg = al.verificar_token(token)
                if ok:
                    al.salvar_tg(token=token, bot=msg)
                    flash(f"Bot {msg} conectado. Agora adicione o bot ao grupo e clique em \"Procurar grupos\".", "ok")
                else:
                    flash(msg, "erro")
            elif acao == "buscar":
                try:
                    grupos = al.buscar_grupos(al.tg["token"])
                    if not grupos:
                        flash("Nenhum grupo encontrado ainda. Adicione o bot ao grupo, mande uma mensagem "
                              "no grupo (ex.: /start) e clique de novo.", "erro")
                except Exception as e:  # noqa: BLE001
                    flash(f"Não foi possível procurar: {e}", "erro")
            elif acao == "grupo":
                al.salvar_tg(chat_id=f["chat_id"], grupo=f.get("nome", ""), ativo=True)
                ok, msg = al.testar_telegram()
                flash(("Grupo escolhido. " + msg) if ok else msg, "ok" if ok else "erro")
            elif acao == "tipos":
                al.salvar_tg(tipos=[t for t in TIPOS_ALERTA if f.get(f"tipo_{t}")],
                             ativo=bool(f.get("ativo")))
                flash("Preferências salvas.", "ok")
            elif acao == "testar":
                ok, msg = al.testar_telegram()
                flash(msg, "ok" if ok else "erro")
            elif acao == "remover":
                db.salvar_conf("telegram", {"ativo": False, "token": "", "chat_id": ""})
                flash("Telegram desconectado.", "ok")
            db.auditar(quem(), f"telegram_{acao}")
            if grupos is None:
                return redirect(url_for("telegram"))
        return render_template("telegram.html", tg=al.tg, ativo=al.telegram_ativo, grupos=grupos,
                               TIPOS_ALERTA=TIPOS_ALERTA)

    # -------------------------------------------------- câmeras e portarias
    @app.route("/cameras", methods=["GET", "POST"])
    @requer("admin")
    def cameras():
        if request.method == "POST":
            f = request.form
            acao = f.get("acao")
            if acao == "portaria":
                db.execute("INSERT INTO portarias (nome, permite_funcionarios) VALUES (?,?)",
                           (f["nome"].strip(), 1 if f.get("permite_funcionarios") else 0))
            elif acao == "portaria_editar":
                db.execute("UPDATE portarias SET nome=?, permite_funcionarios=? WHERE id=?",
                           (f["nome"].strip(), 1 if f.get("permite_funcionarios") else 0, int(f["id"])))
            elif acao == "portaria_apagar":
                db.execute("DELETE FROM portarias WHERE id=?", (int(f["id"]),))
            elif acao in ("camera", "camera_editar"):
                funcao = f.get("funcao", "alternar")
                # Reconhecimento facial precisa da imagem principal; monitoramento usa a leve.
                url = descoberta.ajustar_qualidade(f["url"].strip(), funcao != "monitoramento")
                dados = (f["nome"].strip(), url, int(f["portaria_id"]) if f.get("portaria_id") else None,
                         funcao, 1 if f.get("ativo", "1") == "1" else 0)
                if acao == "camera":
                    db.execute("INSERT INTO cameras (nome, url, portaria_id, funcao, ativo) VALUES (?,?,?,?,?)", dados)
                else:
                    db.execute("UPDATE cameras SET nome=?, url=?, portaria_id=?, funcao=?, ativo=? WHERE id=?",
                               (*dados, int(f["id"])))
            elif acao == "camera_apagar":
                db.execute("DELETE FROM cameras WHERE id=?", (int(f["id"]),))
            db.auditar(quem(), f"cameras_{acao}", f.get("nome", f.get("id", "")))
            sis.cameras.sincronizar()
            flash("Salvo.", "ok")
            return redirect(url_for("cameras"))
        cams = []
        for c in db.query("SELECT c.*, p.nome AS portaria FROM cameras c LEFT JOIN portarias p "
                          "ON p.id=c.portaria_id ORDER BY c.nome"):
            w = sis.cameras.worker(c["id"])
            d = dict(c)
            d["online"] = bool(w and w.online)
            d["url_sem_senha"] = _ocultar_senha(c["url"])
            cams.append(d)
        portarias = db.query("SELECT * FROM portarias ORDER BY nome")
        return render_template("cameras.html", cams=cams, portarias=portarias, desc=estado_descoberta,
                               rede=descoberta.rede_padrao(), marcas_dvr=descoberta.MARCAS_DVR)

    def _cadastrar_canais(marca, ip, porta, usuario, senha, n, portaria_canais=(), portaria_id=None) -> int:
        """Cadastra os canais 1..n de um gravador (pula os que já existem)."""
        nomes = descoberta.nomes_canais(marca, ip, usuario, senha)
        existentes = {r["url"] for r in db.query("SELECT url FROM cameras")}
        criadas = 0
        for c in range(1, n + 1):
            portaria = c in portaria_canais
            d = descoberta.Dispositivo(ip=ip, usuario=usuario, senha=senha,
                                       url_rtsp=f"rtsp://{ip}:{porta}{descoberta.caminho_canal(marca, c, portaria)}")
            url = d.url_com_senha()
            if url in existentes or descoberta.ajustar_qualidade(url, not portaria) in existentes:
                continue
            nome = f"{nomes[c]} (canal {c})" if nomes.get(c) else f"Canal {c}"
            db.execute("INSERT INTO cameras (nome, url, portaria_id, funcao, ativo) VALUES (?,?,?,?,1)",
                       (nome, url, portaria_id if portaria else None, "alternar" if portaria else "monitoramento"))
            criadas += 1
        return criadas

    def _cadastrar_encontrado(r: dict, nome: str | None, url: str | None = None) -> int:
        """Cadastra um aparelho da descoberta: gravador = todos os canais; câmera = 1."""
        if r.get("canais", 1) > 1:
            return _cadastrar_canais(r["marca"], r["ip"], r["porta_rtsp"], r["usuario"], r["senha"], r["canais"])
        url = descoberta.ajustar_qualidade(url or r["url"], False)
        if db.one("SELECT id FROM cameras WHERE url=? OR url=?", (url, descoberta.ajustar_qualidade(url, True))):
            return 0
        db.execute("INSERT INTO cameras (nome, url, funcao, ativo) VALUES (?,?,?,1)",
                   (nome or f"Câmera {r['ip']}", url, "monitoramento"))
        return 1

    @app.route("/cameras/gravador", methods=["POST"])
    @requer("admin")
    def adicionar_gravador():
        """Cadastra todos os canais de um DVR/NVR de uma vez."""
        f = request.form
        marca, ip = f.get("marca", "intelbras"), f["ip"].strip()
        porta = int(f.get("porta") or 554)
        usuario, senha = f["usuario"].strip(), f.get("senha", "")
        n = max(1, min(int(f.get("canais") or 16), 128))
        portaria_canais = {int(x) for x in re.findall(r"\d+", f.get("canais_portaria", ""))}
        portaria_id = int(f["portaria_id"]) if f.get("portaria_id") else None
        sit = descoberta.testar_gravador(marca, ip, porta, usuario, senha)
        if sit != "ok":
            flash({
                "senha_recusada": "O gravador recusou o usuário/senha. Confira (é o mesmo do DVR/app). "
                                  "Atenção: várias tentativas erradas bloqueiam o usuário por ~30 minutos.",
                "sem_resposta": f"O gravador {ip}:{porta} não respondeu. Confira o IP e a porta RTSP "
                                "(Menu → Rede → Conexão no DVR).",
                "caminho_desconhecido": "O gravador aceitou a conexão, mas nenhum canal de 1 a 16 entregou "
                                        "vídeo. Confira a marca escolhida e se as câmeras aparecem no navegador.",
            }[sit], "erro")
            return redirect(url_for("cameras") + "#gravador")
        criadas = _cadastrar_canais(marca, ip, porta, usuario, senha, n, portaria_canais, portaria_id)
        db.auditar(quem(), "adicionou_gravador", f"{marca} {ip} {criadas} canais")
        sis.cameras.sincronizar()
        flash(f"{criadas} canal(is) do gravador {ip} cadastrado(s). Canais sem câmera ligada aparecem "
              "\"Sem imagem\": desligue ou apague esses.", "ok")
        return redirect(url_for("cameras"))

    @app.route("/cameras/descobrir", methods=["POST"])
    @requer("admin")
    def descobrir():
        if estado_descoberta["rodando"]:
            return redirect(url_for("cameras"))
        rede = request.form.get("rede", "").strip() or None
        creds = _ler_credenciais(request.form.get("credenciais", ""))
        estado_descoberta.update(rodando=True, log=[], resultado=[])
        db.auditar(quem(), "descobrir_cameras", rede or "")

        def rodar():
            try:
                res = descoberta.descobrir(rede, creds or None, log=estado_descoberta["log"].append)
                estado_descoberta["resultado"] = [
                    {"ip": d.ip, "marca": d.marca, "modelo": d.modelo, "situacao": d.situacao,
                     "porta_rtsp": d.porta_rtsp, "canais": d.canais, "usuario": d.usuario, "senha": d.senha,
                     "url": d.url_com_senha(), "url_exibir": d.url_rtsp, "onvif": d.onvif,
                     "portas": d.portas} for d in res]
                estado_descoberta["log"].append(f"Concluído: {len(res)} dispositivo(s).")
            except Exception as e:  # noqa: BLE001
                estado_descoberta["log"].append(f"Erro: {e}")
            finally:
                estado_descoberta["rodando"] = False
        threading.Thread(target=rodar, daemon=True).start()
        return redirect(url_for("cameras") + "#descoberta")

    @app.route("/api/descoberta")
    @requer("admin")
    def api_descoberta():
        return jsonify(rodando=estado_descoberta["rodando"], log=estado_descoberta["log"][-50:],
                       resultado=[{k: v for k, v in r.items() if k not in ("url", "senha")}
                                  for r in estado_descoberta["resultado"]])

    @app.route("/cameras/adicionar-descoberta", methods=["POST"])
    @requer("admin")
    def adicionar_descoberta():
        i = int(request.form["indice"])
        r = estado_descoberta["resultado"][i]
        url = r["url"]
        usuario, senha = request.form.get("usuario", "").strip(), request.form.get("senha", "")
        if usuario:
            # Testa o usuário/senha digitados antes de salvar.
            achada, sit = descoberta.encontrar_url(r["ip"], r["porta_rtsp"], r["marca"], usuario, senha)
            if sit != "ok":
                flash(f"Câmera {r['ip']}: " + (
                    "usuário ou senha recusados pela câmera. Confira na própria câmera/NVR "
                    "(atenção: muitas tentativas erradas bloqueiam a conta por alguns minutos)."
                    if sit == "senha_recusada" else
                    "a senha foi aceita, mas o endereço do vídeo não foi encontrado. "
                    "Cadastre manualmente com o endereço RTSP do manual da câmera."), "erro")
                return redirect(url_for("cameras") + "#descoberta")
            d = descoberta.Dispositivo(ip=r["ip"], url_rtsp=achada, usuario=usuario, senha=senha)
            url = d.url_com_senha()
        elif r["situacao"] != "ok":
            flash(f"Câmera {r['ip']} pede usuário e senha. Preencha antes de adicionar.", "erro")
            return redirect(url_for("cameras") + "#descoberta")
        if usuario:
            r = dict(r, usuario=usuario, senha=senha, url=url,
                     canais=descoberta.contar_canais(r["marca"], r["ip"], r["porta_rtsp"], usuario, senha))
        n = _cadastrar_encontrado(r, request.form.get("nome"), url)
        db.auditar(quem(), "adicionou_camera_descoberta", f"{r['ip']} ({n})")
        sis.cameras.sincronizar()
        flash(f"{r['ip']}: {n} câmera(s) adicionada(s). Edite a da portaria para escolher a portaria e a função.", "ok")
        return redirect(url_for("cameras"))

    @app.route("/cameras/adicionar-todas", methods=["POST"])
    @requer("admin")
    def adicionar_todas():
        total = sum(_cadastrar_encontrado(r, None) for r in estado_descoberta["resultado"] if r["situacao"] == "ok")
        db.auditar(quem(), "adicionou_todas_descoberta", str(total))
        sis.cameras.sincronizar()
        flash(f"{total} câmera(s) adicionada(s). Agora edite a(s) câmera(s) da portaria: escolha a portaria "
              "e a função (ela passa automaticamente para alta qualidade).", "ok")
        return redirect(url_for("cameras"))

    # -------------------------------------------------------------- usuários
    @app.route("/usuarios", methods=["GET", "POST"])
    @requer("admin")
    def usuarios():
        if request.method == "POST":
            f = request.form
            if f.get("acao") == "novo":
                if len(f["senha"]) < 8:
                    flash("A senha precisa ter pelo menos 8 caracteres.", "erro")
                elif db.one("SELECT id FROM usuarios WHERE login=?", (f["login"].strip(),)):
                    flash("Esse login já existe.", "erro")
                else:
                    db.execute("INSERT INTO usuarios (login, nome, senha_hash, perfil) VALUES (?,?,?,?)",
                               (f["login"].strip(), f["nome"].strip(), generate_password_hash(f["senha"]),
                                f["perfil"]))
                    flash("Usuário criado.", "ok")
            elif f.get("acao") == "alternar":
                uid = int(f["id"])
                if uid == g.usuario["id"]:
                    flash("Você não pode desativar a si mesmo.", "erro")
                else:
                    db.execute("UPDATE usuarios SET ativo = 1 - ativo WHERE id=?", (uid,))
            elif f.get("acao") == "senha":
                if len(f["senha"]) < 8:
                    flash("A senha precisa ter pelo menos 8 caracteres.", "erro")
                else:
                    db.execute("UPDATE usuarios SET senha_hash=? WHERE id=?",
                               (generate_password_hash(f["senha"]), int(f["id"])))
                    flash("Senha alterada.", "ok")
            db.auditar(quem(), f"usuarios_{f.get('acao')}", f.get("login", f.get("id", "")))
            return redirect(url_for("usuarios"))
        return render_template("usuarios.html", lista=db.query("SELECT * FROM usuarios ORDER BY nome"))

    @app.route("/auditoria")
    @requer("admin")
    def auditoria():
        return render_template("auditoria.html",
                               lista=db.query("SELECT * FROM auditoria ORDER BY id DESC LIMIT 500"))

    return app


def _ler_credenciais(texto: str) -> list[tuple[str, str]]:
    """Aceita 'usuario:senha' ou 'usuario senha', um por linha."""
    creds = []
    for ln in texto.splitlines():
        ln = ln.strip()
        if not ln:
            continue
        if ":" in ln:
            u, sn = ln.split(":", 1)
        elif " " in ln:
            u, sn = ln.split(None, 1)
        else:
            u, sn = ln, ""
        creds.append((u.strip(), sn.strip()))
    return creds


def _ocultar_senha(url: str) -> str:
    import re
    return re.sub(r"(://[^:/@]+:)[^@]*@", r"\1****@", url)
