"""
Agente do AcessoRemoto: roda no computador que será acessado.

- Mostra uma janela com o ID e a senha deste computador.
- Cada pedido de conexão precisa ser ACEITO pelo usuário (a não ser que
  você inicie com --sem-confirmacao, para acessar seus próprios PCs).
- Enquanto houver sessão, a janela avisa que a tela está sendo vista e tem
  um botão para encerrar na hora.

Uso:  python agente.py --servidor http://IP_DO_SERVIDOR:8080
"""
import argparse
import asyncio
import concurrent.futures
import io
import json
import queue
import secrets
import string
import sys
import threading
import time
from pathlib import Path

import aiohttp
import mss

_MSS = getattr(mss, "MSS", None) or mss.mss
from PIL import Image
from pynput.keyboard import Controller as Teclado, Key
from pynput.mouse import Button, Controller as Mouse

ARQ_ID = Path.home() / ".acessoremoto_id"
MAX_TENTATIVAS = 5
BLOQUEIO_SEG = 60

TECLAS = {
    "Enter": Key.enter, "Backspace": Key.backspace, "Tab": Key.tab, "Escape": Key.esc,
    " ": Key.space, "Delete": Key.delete, "Insert": Key.insert, "Home": Key.home, "End": Key.end,
    "PageUp": Key.page_up, "PageDown": Key.page_down, "ArrowLeft": Key.left, "ArrowRight": Key.right,
    "ArrowUp": Key.up, "ArrowDown": Key.down, "Shift": Key.shift, "Control": Key.ctrl,
    "Alt": Key.alt, "AltGraph": Key.alt_gr, "Meta": Key.cmd, "CapsLock": Key.caps_lock,
    **{f"F{i}": getattr(Key, f"f{i}") for i in range(1, 13)},
}
BOTOES = {0: Button.left, 1: Button.middle, 2: Button.right}


def gerar_senha() -> str:
    alfabeto = string.ascii_lowercase.replace("l", "").replace("o", "") + "23456789"
    return "".join(secrets.choice(alfabeto) for _ in range(8))


def ativar_dpi_windows() -> None:
    """Sem isso, no Windows com escala 125%/150% o clique cai no lugar errado."""
    if sys.platform == "win32":
        try:
            import ctypes
            ctypes.windll.shcore.SetProcessDpiAwareness(2)
        except Exception:
            pass


class Agente:
    def __init__(self, servidor: str, senha: str, confirmar: bool, fps: int, qualidade: int, largura: int, ui):
        url = servidor.rstrip("/")
        url = url.replace("https://", "wss://").replace("http://", "ws://")
        if not url.startswith("ws"):
            url = "ws://" + url
        self.url = url + "/ws/host"
        self.senha = senha
        self.confirmar = confirmar
        self.fps = fps
        self.qualidade = qualidade
        self.largura = largura
        self.ui = ui
        self.ws: aiohttp.ClientWebSocketResponse | None = None
        self.loop: asyncio.AbstractEventLoop | None = None
        self.tarefa_tela: asyncio.Task | None = None
        self.mouse = Mouse()
        self.teclado = Teclado()
        self.pressionadas: set = set()
        self.falhas = 0
        self.bloqueado_ate = 0.0
        self.monitor = None

    # ------------------------------------------------------------ conexão
    async def executar(self) -> None:
        self.loop = asyncio.get_running_loop()
        espera = 1
        while True:
            try:
                self.ui.status("Conectando ao servidor...", False)
                async with aiohttp.ClientSession() as s:
                    async with s.ws_connect(self.url, heartbeat=20, max_msg_size=0) as ws:
                        self.ws = ws
                        espera = 1
                        id_salvo = ARQ_ID.read_text().strip() if ARQ_ID.exists() else ""
                        await ws.send_json({"type": "register", "id": id_salvo})
                        async for msg in ws:
                            if msg.type == aiohttp.WSMsgType.TEXT:
                                await self._mensagem(json.loads(msg.data))
            except (aiohttp.ClientError, OSError) as e:
                self.ui.status(f"Sem conexão com o servidor ({e.__class__.__name__}). Tentando de novo...", False)
            finally:
                await self._parar_sessao()
                self.ws = None
            await asyncio.sleep(espera)
            espera = min(espera * 2, 30)

    async def _mensagem(self, d: dict) -> None:
        t = d.get("type")
        if t == "registered":
            ARQ_ID.write_text(d["id"])
            self.ui.mostrar_id(d["id"], self.senha)
            self.ui.status("Pronto. Aguardando conexões.", False)
        elif t == "request":
            await self._pedido(d)
        elif t == "input":
            try:
                self._entrada(d.get("event") or {})
            except Exception:
                pass
        elif t == "end":
            await self._parar_sessao()
            self.ui.status(d.get("reason", "Sessão encerrada."), False)

    async def _pedido(self, d: dict) -> None:
        if time.time() < self.bloqueado_ate:
            await self.ws.send_json({"type": "reject", "reason": "Muitas tentativas. Aguarde e tente de novo."})
            return
        if not secrets.compare_digest(str(d.get("password", "")).encode(), self.senha.encode()):
            self.falhas += 1
            if self.falhas >= MAX_TENTATIVAS:
                self.falhas = 0
                self.bloqueado_ate = time.time() + BLOQUEIO_SEG
            await self.ws.send_json({"type": "reject", "reason": "Senha incorreta."})
            return
        self.falhas = 0
        origem = d.get("from", "?")
        if self.confirmar:
            self.ui.status(f"Pedido de acesso de {origem}...", False)
            aceito = await self.ui.perguntar(origem)
            if not aceito:
                await self.ws.send_json({"type": "reject", "reason": "O usuário recusou o acesso."})
                self.ui.status("Acesso recusado. Aguardando conexões.", False)
                return
        with _MSS() as sct:
            self.monitor = dict(sct.monitors[1])  # monitor principal
        await self.ws.send_json({"type": "accept", "width": self.monitor["width"], "height": self.monitor["height"]})
        self.ui.status(f"SESSÃO ATIVA: {origem} está vendo e controlando esta tela.", True)
        self.tarefa_tela = asyncio.create_task(self._transmitir())

    async def encerrar(self) -> None:
        """Chamado pelo botão 'Encerrar sessão'."""
        if self.tarefa_tela and self.ws and not self.ws.closed:
            await self.ws.send_json({"type": "end"})
        await self._parar_sessao()
        self.ui.status("Sessão encerrada por você. Aguardando conexões.", False)

    async def _parar_sessao(self) -> None:
        if self.tarefa_tela:
            self.tarefa_tela.cancel()
            self.tarefa_tela = None
        for k in list(self.pressionadas):
            try:
                self.teclado.release(k)
            except Exception:
                pass
        self.pressionadas.clear()

    # ------------------------------------------------------------ tela
    def _capturar(self, sct) -> bytes:
        shot = sct.grab(self.monitor)
        img = Image.frombytes("RGB", shot.size, shot.bgra, "raw", "BGRX")
        if img.width > self.largura:
            alt = round(img.height * self.largura / img.width)
            img = img.resize((self.largura, alt), Image.BILINEAR)
        buf = io.BytesIO()
        img.save(buf, "JPEG", quality=self.qualidade)
        return buf.getvalue()

    async def _transmitir(self) -> None:
        intervalo = 1 / self.fps
        anterior = b""
        ultimo_envio = 0.0
        with _MSS() as sct:
            while self.ws and not self.ws.closed:
                inicio = time.monotonic()
                quadro = await asyncio.to_thread(self._capturar, sct)
                # só envia se a tela mudou (ou a cada 2 s, por garantia)
                if quadro != anterior or inicio - ultimo_envio > 2:
                    await self.ws.send_bytes(quadro)
                    anterior, ultimo_envio = quadro, inicio
                await asyncio.sleep(max(0, intervalo - (time.monotonic() - inicio)))

    # ------------------------------------------------------------ mouse e teclado
    def _ponto(self, ev) -> tuple[int, int]:
        m = self.monitor
        x = m["left"] + min(max(float(ev.get("x", 0)), 0), 1) * (m["width"] - 1)
        y = m["top"] + min(max(float(ev.get("y", 0)), 0), 1) * (m["height"] - 1)
        return round(x), round(y)

    def _tecla(self, ev):
        key, code = str(ev.get("key", "")), str(ev.get("code", ""))
        if key in TECLAS:
            return TECLAS[key], False
        if len(key) == 1:
            base = None
            if code.startswith("Key") and len(code) == 4:
                base = code[3].lower()
            elif code.startswith("Digit") and len(code) == 6:
                base = code[5]
            if base is not None and key.lower() in (base, base.upper()):
                return base, False  # tecla física: Shift/Ctrl reais definem o resultado
            return key, True  # caractere composto (ç, á, ?, ...): digita direto
        return None, False

    def _entrada(self, ev: dict) -> None:
        if not self.tarefa_tela or not self.monitor:
            return
        t = ev.get("type")
        if t == "move":
            self.mouse.position = self._ponto(ev)
        elif t in ("down", "up"):
            self.mouse.position = self._ponto(ev)
            botao = BOTOES.get(ev.get("button"), Button.left)
            (self.mouse.press if t == "down" else self.mouse.release)(botao)
        elif t == "wheel":
            self.mouse.scroll(int(ev.get("dx", 0)), -int(ev.get("dy", 0)))
        elif t in ("keydown", "keyup"):
            tecla, digitar = self._tecla(ev)
            if tecla is None:
                return
            if digitar:
                if t == "keydown":
                    self.teclado.type(tecla)
            elif t == "keydown":
                self.teclado.press(tecla)
                self.pressionadas.add(tecla)
            else:
                self.teclado.release(tecla)
                self.pressionadas.discard(tecla)


# ================================================================ interfaces
class InterfaceConsole:
    def mostrar_id(self, i, senha):
        print("\n" + "=" * 44)
        print(f"  Seu ID:    {i[:3]} {i[3:6]} {i[6:]}")
        print(f"  Senha:     {senha}")
        print("=" * 44 + "\n", flush=True)

    def status(self, texto, ativo):
        print(("[!] " if ativo else "[i] ") + texto, flush=True)

    async def perguntar(self, origem):
        resp = await asyncio.to_thread(input, f"\n>>> {origem} quer acessar este computador. Permitir? (s/n): ")
        return resp.strip().lower() in ("s", "sim", "y", "yes")


class InterfaceJanela:
    """Janela simples em tkinter. As chamadas vindas do agente passam por uma fila."""

    def __init__(self, agente_ref):
        import tkinter as tk
        self.tk = tk
        self.fila: queue.Queue = queue.Queue()
        self.agente_ref = agente_ref
        r = self.root = tk.Tk()
        r.title("AcessoRemoto")
        r.geometry("380x260")
        r.resizable(False, False)
        r.configure(bg="#1e2230")
        estilo = {"bg": "#1e2230", "fg": "#eeeeee"}
        tk.Label(r, text="Este computador", font=("Segoe UI", 11), **estilo).pack(pady=(14, 0))
        self.lbl_id = tk.Label(r, text="--- --- ---", font=("Segoe UI", 26, "bold"), bg="#1e2230", fg="#ef4444")
        self.lbl_id.pack()
        self.lbl_senha = tk.Label(r, text="Senha: ...", font=("Consolas", 14), **estilo)
        self.lbl_senha.pack(pady=4)
        tk.Button(r, text="Gerar nova senha", command=self._nova_senha).pack(pady=2)
        self.lbl_status = tk.Label(r, text="Iniciando...", wraplength=350, font=("Segoe UI", 10), **estilo)
        self.lbl_status.pack(pady=10)
        self.btn_encerrar = tk.Button(r, text="Encerrar sessão", bg="#ef4444", fg="white",
                                      state="disabled", command=self._encerrar)
        self.btn_encerrar.pack()
        r.after(100, self._processar)

    def _processar(self):
        while True:
            try:
                self.fila.get_nowait()()
            except queue.Empty:
                break
        self.root.after(100, self._processar)

    def _no_agente(self, coro):
        ag = self.agente_ref()
        if ag and ag.loop:
            asyncio.run_coroutine_threadsafe(coro, ag.loop)

    def _encerrar(self):
        ag = self.agente_ref()
        if ag:
            self._no_agente(ag.encerrar())

    def _nova_senha(self):
        ag = self.agente_ref()
        if ag:
            ag.senha = gerar_senha()
            self.lbl_senha.config(text=f"Senha: {ag.senha}")

    # métodos chamados pelo agente (outra thread)
    def mostrar_id(self, i, senha):
        self.fila.put(lambda: (self.lbl_id.config(text=f"{i[:3]} {i[3:6]} {i[6:]}"),
                               self.lbl_senha.config(text=f"Senha: {senha}")))

    def status(self, texto, ativo):
        def f():
            self.lbl_status.config(text=texto, fg="#fbbf24" if ativo else "#aab")
            self.btn_encerrar.config(state="normal" if ativo else "disabled")
            self.root.title("AcessoRemoto - SESSÃO ATIVA" if ativo else "AcessoRemoto")
            if ativo:
                self.root.deiconify()
                self.root.attributes("-topmost", True)
            else:
                self.root.attributes("-topmost", False)
        self.fila.put(f)

    async def perguntar(self, origem):
        from tkinter import messagebox
        fut: concurrent.futures.Future = concurrent.futures.Future()

        def f():
            self.root.deiconify()
            self.root.lift()
            fut.set_result(messagebox.askyesno(
                "Pedido de acesso",
                f"{origem} quer ver e controlar este computador.\n\nPermitir?",
                parent=self.root))
        self.fila.put(f)
        return await asyncio.wrap_future(fut)


def main():
    p = argparse.ArgumentParser(description="Agente do AcessoRemoto")
    p.add_argument("--servidor", default="http://localhost:8080", help="endereço do servidor")
    p.add_argument("--senha", help="senha fixa (padrão: gera uma aleatória)")
    p.add_argument("--sem-confirmacao", action="store_true",
                   help="aceita sem perguntar se a senha estiver certa (use só nos seus PCs)")
    p.add_argument("--console", action="store_true", help="sem janela, só no terminal")
    p.add_argument("--fps", type=int, default=10)
    p.add_argument("--qualidade", type=int, default=60, help="qualidade JPEG 1-95")
    p.add_argument("--largura", type=int, default=1366, help="largura máxima da imagem enviada")
    a = p.parse_args()

    ativar_dpi_windows()
    senha = a.senha or gerar_senha()
    if a.sem_confirmacao and not a.senha:
        print("Aviso: com --sem-confirmacao, defina uma senha forte com --senha.")

    janela = None
    if not a.console:
        try:
            ref_holder = {}
            janela = InterfaceJanela(lambda: ref_holder.get("a"))
        except Exception as e:
            print(f"Janela indisponível ({e}); usando o modo console.")
            janela = None

    ui = janela or InterfaceConsole()
    agente = Agente(a.servidor, senha, not a.sem_confirmacao, a.fps, a.qualidade, a.largura, ui)

    if janela is None:
        try:
            asyncio.run(agente.executar())
        except KeyboardInterrupt:
            pass
        return

    ref_holder["a"] = agente
    threading.Thread(target=lambda: asyncio.run(agente.executar()), daemon=True).start()
    janela.root.mainloop()


if __name__ == "__main__":
    main()
