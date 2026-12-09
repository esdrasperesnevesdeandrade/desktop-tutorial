"""Uso:
    python -m camwatch                   inicia o sistema (site + câmeras)
    python -m camwatch descobrir         procura câmeras na rede e mostra o resultado
    python -m camwatch baixar-modelos    baixa os modelos de reconhecimento facial
    python -m camwatch nova-senha admin  troca a senha de um usuário do sistema
    python -m camwatch --config outro.yaml ...
"""
from __future__ import annotations

import argparse
import logging
import sys
from logging.handlers import RotatingFileHandler


def main(argv=None):
    ap = argparse.ArgumentParser(prog="camwatch", description="Monitoramento e controle de acesso por câmeras")
    ap.add_argument("--config", default="config.yaml")
    sub = ap.add_subparsers(dest="cmd")
    sub.add_parser("iniciar")
    d = sub.add_parser("descobrir")
    d.add_argument("--rede", help="ex.: 192.168.1.0/24 (padrão: a rede deste computador)")
    d.add_argument("--senha", action="append", default=[], help="usuario:senha (pode repetir)")
    sub.add_parser("baixar-modelos")
    ns = sub.add_parser("nova-senha", help="troca a senha de um usuário do sistema (ex.: admin esquecido)")
    ns.add_argument("login")
    args = ap.parse_args(argv)

    from .config import Config
    cfg = Config(args.config)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s",
                        handlers=[logging.StreamHandler(sys.stdout),
                                  RotatingFileHandler(cfg.data_dir / "camwatch.log", maxBytes=5_000_000,
                                                      backupCount=3, encoding="utf-8")])

    if args.cmd == "baixar-modelos":
        from .faces import baixar_modelos
        baixar_modelos(cfg.models_dir)
        print("Modelos prontos em", cfg.models_dir)
        return

    if args.cmd == "nova-senha":
        import getpass
        from werkzeug.security import generate_password_hash
        from .db import Database
        db = Database(cfg.db_path)
        u = db.one("SELECT id FROM usuarios WHERE login=?", (args.login,))
        if not u:
            print("Usuário não encontrado. Usuários:", ", ".join(r["login"] for r in db.query("SELECT login FROM usuarios")))
            return
        senha = getpass.getpass("Nova senha (mínimo 8 caracteres): ")
        if len(senha) < 8:
            print("Senha muito curta.")
            return
        db.execute("UPDATE usuarios SET senha_hash=?, ativo=1 WHERE id=?", (generate_password_hash(senha), u["id"]))
        db.auditar("terminal", "nova_senha", args.login)
        print("Senha alterada.")
        return

    if args.cmd == "descobrir":
        from .descoberta import descobrir
        creds = [tuple(s.split(":", 1)) for s in args.senha if ":" in s]
        res = descobrir(args.rede, creds or None)
        print(f"\n{len(res)} dispositivo(s) encontrado(s):")
        for r in res:
            print(f"  {r.ip:15s} {r.marca:12s} {r.situacao:22s} {r.url_rtsp}")
        return

    from .faces import baixar_modelos
    baixar_modelos(cfg.models_dir)
    from .app import Sistema
    from .web import criar_site
    sis = Sistema(cfg)
    site = criar_site(sis)
    host, port = cfg["web"]["host"], int(cfg["web"]["port"])
    print(f"\n  Sistema rodando. Abra no navegador: http://localhost:{port}\n")
    try:
        from waitress import serve
        # Cada vídeo ao vivo aberto usa uma conexão: deixe threads de sobra.
        serve(site, host=host, port=port, threads=64, channel_timeout=300)
    except ImportError:
        site.run(host=host, port=port, threaded=True)
    finally:
        sis.parar()


if __name__ == "__main__":
    main()
