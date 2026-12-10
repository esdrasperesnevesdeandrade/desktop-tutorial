"""
Servidor de intermediação do AcessoRemoto.

- Agentes (computadores que serão acessados) conectam em /ws/host e recebem um ID.
- Visualizadores (navegador) conectam em /ws/viewer informando ID + senha.
- O agente confere a senha e pede autorização ao usuário da máquina.
- Depois de aceito, o servidor apenas repassa: imagens (agente -> navegador)
  e comandos de mouse/teclado (navegador -> agente).

Uso:  python servidor.py [--porta 8080]
"""
import argparse
import asyncio
import json
import logging
import secrets
from pathlib import Path

from aiohttp import WSMsgType, web

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("servidor")

STATIC = Path(__file__).parent / "static"


class Host:
    def __init__(self, host_id: str, ws: web.WebSocketResponse):
        self.id = host_id
        self.ws = ws
        self.viewer: web.WebSocketResponse | None = None  # visualizador pendente ou ativo
        self.active = False


hosts: dict[str, Host] = {}


def novo_id() -> str:
    while True:
        i = str(secrets.randbelow(900_000_000) + 100_000_000)
        if i not in hosts:
            return i


async def enviar(ws, obj) -> None:
    if ws is not None and not ws.closed:
        try:
            await ws.send_str(json.dumps(obj))
        except ConnectionError:
            pass


async def encerrar_sessao(host: Host, motivo: str, avisar_host=True, avisar_viewer=True) -> None:
    viewer = host.viewer
    host.viewer = None
    host.active = False
    if avisar_viewer and viewer is not None:
        await enviar(viewer, {"type": "end", "reason": motivo})
        await viewer.close()
    if avisar_host:
        await enviar(host.ws, {"type": "end", "reason": motivo})


async def ws_host(request: web.Request) -> web.WebSocketResponse:
    ws = web.WebSocketResponse(heartbeat=20, max_msg_size=0)
    await ws.prepare(request)
    host: Host | None = None
    try:
        async for msg in ws:
            if msg.type == WSMsgType.BINARY:
                # quadro de tela -> repassa ao visualizador ativo
                if host and host.active and host.viewer and not host.viewer.closed:
                    try:
                        await host.viewer.send_bytes(msg.data)
                    except ConnectionError:
                        pass
                continue
            if msg.type != WSMsgType.TEXT:
                continue
            data = json.loads(msg.data)
            t = data.get("type")

            if t == "register" and host is None:
                pedido = str(data.get("id", ""))
                hid = pedido if (pedido.isdigit() and len(pedido) == 9 and pedido not in hosts) else novo_id()
                host = Host(hid, ws)
                hosts[hid] = host
                await enviar(ws, {"type": "registered", "id": hid})
                log.info("Agente registrado: %s", hid)

            elif host is None:
                continue

            elif t == "accept" and host.viewer is not None and not host.active:
                host.active = True
                await enviar(host.viewer, {"type": "accepted",
                                           "width": data.get("width"), "height": data.get("height")})
                log.info("Sessão iniciada no agente %s", host.id)

            elif t == "reject" and host.viewer is not None and not host.active:
                v = host.viewer
                host.viewer = None
                await enviar(v, {"type": "rejected", "reason": data.get("reason", "Recusado")})
                await v.close()

            elif t == "end":
                await encerrar_sessao(host, "Sessão encerrada pelo computador remoto", avisar_host=False)
    finally:
        if host is not None:
            hosts.pop(host.id, None)
            await encerrar_sessao(host, "O computador remoto se desconectou", avisar_host=False)
            log.info("Agente desconectado: %s", host.id)
    return ws


async def ws_viewer(request: web.Request) -> web.WebSocketResponse:
    ws = web.WebSocketResponse(heartbeat=20, max_msg_size=1 << 20)
    await ws.prepare(request)
    host: Host | None = None
    ip = request.headers.get("X-Forwarded-For", request.remote or "?")
    try:
        async for msg in ws:
            if msg.type != WSMsgType.TEXT:
                continue
            data = json.loads(msg.data)

            if host is None:
                if data.get("type") != "connect":
                    continue
                hid = str(data.get("id", "")).replace(" ", "")
                h = hosts.get(hid)
                if h is None:
                    await enviar(ws, {"type": "error", "reason": "ID não encontrado ou computador offline"})
                    break
                if h.viewer is not None:
                    await enviar(ws, {"type": "error", "reason": "Computador ocupado em outra sessão"})
                    break
                host = h
                host.viewer = ws
                await enviar(host.ws, {"type": "request", "password": str(data.get("password", "")), "from": ip})
                await enviar(ws, {"type": "waiting"})
                continue

            # comandos de entrada: só repassa se a sessão foi aceita e é deste visualizador
            if host.active and host.viewer is ws:
                if data.get("type") == "end":
                    await encerrar_sessao(host, "Visualizador desconectou", avisar_viewer=False)
                    break
                await enviar(host.ws, {"type": "input", "event": data})
    finally:
        if host is not None and host.viewer is ws:
            await encerrar_sessao(host, "Visualizador desconectou", avisar_viewer=False)
    return ws


async def index(_request):
    return web.FileResponse(STATIC / "index.html")


def criar_app() -> web.Application:
    app = web.Application()
    app.router.add_get("/", index)
    app.router.add_get("/ws/host", ws_host)
    app.router.add_get("/ws/viewer", ws_viewer)
    app.router.add_static("/static", STATIC)
    return app


if __name__ == "__main__":
    p = argparse.ArgumentParser(description="Servidor do AcessoRemoto")
    p.add_argument("--host", default="0.0.0.0")
    p.add_argument("--porta", type=int, default=8080)
    a = p.parse_args()
    web.run_app(criar_app(), host=a.host, port=a.porta)
