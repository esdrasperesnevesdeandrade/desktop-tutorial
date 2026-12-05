"""Controle remoto da TV (Android TV) pelo navegador.

Requisitos: Python 3 e ADB instalados no computador, TV na mesma rede
com "Depuracao USB" ativada nas Opcoes do desenvolvedor.

Uso:  python controle_tv.py
Depois abra http://localhost:8765 no navegador (ou no celular, usando o IP do computador).
"""
import http.server
import json
import subprocess
import urllib.parse

TV_IP = "192.168.1.36:5555"
PORTA = 8765

TECLAS = {
    "power": 26, "home": 3, "voltar": 4, "menu": 82,
    "cima": 19, "baixo": 20, "esquerda": 21, "direita": 22, "ok": 23,
    "vol_mais": 24, "vol_menos": 25, "mudo": 164,
    "play_pause": 85, "canal_mais": 166, "canal_menos": 167,
}

APPS = {
    "youtube": "com.google.android.youtube.tv",
    "netflix": "com.netflix.ninja",
    "spotify": "com.spotify.tv.android",
    "prime": "com.amazon.amazonvideo.livingroom",
    "globoplay": "com.globo.globotv",
}


def adb(*args):
    r = subprocess.run(["adb", "-s", TV_IP, *args], capture_output=True, text=True, timeout=15)
    return (r.stdout + r.stderr).strip()


def conectar():
    r = subprocess.run(["adb", "connect", TV_IP], capture_output=True, text=True, timeout=15)
    return (r.stdout + r.stderr).strip()


PAGINA = """<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Controle da TV</title><style>
body{font-family:system-ui,sans-serif;background:#16181d;color:#eee;display:flex;justify-content:center;margin:0;padding:16px}
.c{max-width:340px;width:100%}h1{font-size:20px;text-align:center}
.g{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0}
button{background:#2b2f38;color:#eee;border:0;border-radius:12px;padding:16px 4px;font-size:15px;cursor:pointer}
button:active{background:#4a5160}.p{background:#b3261e}.ok{background:#3b5bdb}
input{width:100%;box-sizing:border-box;padding:12px;border-radius:10px;border:0;margin-top:6px;font-size:15px}
#s{font-size:12px;color:#9aa;text-align:center;min-height:16px;word-break:break-all}
</style></head><body><div class="c"><h1>📺 Controle da TV</h1>
<div class="g"><button onclick="c('conectar')">Conectar</button><span></span><button class="p" onclick="k('power')">⏻</button></div>
<div class="g"><span></span><button onclick="k('cima')">▲</button><span></span>
<button onclick="k('esquerda')">◀</button><button class="ok" onclick="k('ok')">OK</button><button onclick="k('direita')">▶</button>
<span></span><button onclick="k('baixo')">▼</button><span></span></div>
<div class="g"><button onclick="k('voltar')">↩ Voltar</button><button onclick="k('home')">⌂ Início</button><button onclick="k('menu')">☰ Menu</button>
<button onclick="k('vol_menos')">🔉 −</button><button onclick="k('mudo')">🔇</button><button onclick="k('vol_mais')">🔊 +</button>
<button onclick="k('canal_menos')">CH −</button><button onclick="k('play_pause')">⏯</button><button onclick="k('canal_mais')">CH +</button></div>
<div class="g"><button onclick="a('youtube')">YouTube</button><button onclick="a('netflix')">Netflix</button><button onclick="a('spotify')">Spotify</button>
<button onclick="a('prime')">Prime</button><button onclick="a('globoplay')">Globoplay</button><span></span></div>
<input id="t" placeholder="Digitar texto na TV e apertar Enter" onkeydown="if(event.key==='Enter'){c('texto',this.value);this.value=''}">
<input id="u" placeholder="Link do YouTube para abrir na TV + Enter" onkeydown="if(event.key==='Enter'){c('link',this.value);this.value=''}">
<p id="s"></p></div><script>
async function c(acao,valor=''){document.getElementById('s').textContent='...';
const r=await fetch('/cmd?acao='+acao+'&valor='+encodeURIComponent(valor));
const j=await r.json();document.getElementById('s').textContent=j.saida||'ok'}
const k=v=>c('tecla',v),a=v=>c('app',v);
</script></body></html>"""


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _envia(self, corpo, tipo):
        dados = corpo.encode()
        self.send_response(200)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(dados)))
        self.end_headers()
        self.wfile.write(dados)

    def do_GET(self):
        url = urllib.parse.urlparse(self.path)
        if url.path != "/cmd":
            return self._envia(PAGINA, "text/html; charset=utf-8")
        q = urllib.parse.parse_qs(url.query)
        acao = q.get("acao", [""])[0]
        valor = q.get("valor", [""])[0]
        try:
            if acao == "conectar":
                saida = conectar()
            elif acao == "tecla" and valor in TECLAS:
                saida = adb("shell", "input", "keyevent", str(TECLAS[valor]))
            elif acao == "app" and valor in APPS:
                saida = adb("shell", "monkey", "-p", APPS[valor],
                            "-c", "android.intent.category.LEANBACK_LAUNCHER", "1")
                saida = "" if "Events injected" in saida else saida
            elif acao == "texto":
                saida = adb("shell", "input", "text", valor.replace(" ", "%s"))
            elif acao == "link" and valor.startswith("http"):
                saida = adb("shell", "am", "start", "-a", "android.intent.action.VIEW", "-d", valor)
            else:
                saida = "comando invalido"
        except FileNotFoundError:
            saida = "ADB nao encontrado. Instale o Android Platform Tools."
        except subprocess.TimeoutExpired:
            saida = "A TV nao respondeu. Ela esta ligada e na mesma rede?"
        self._envia(json.dumps({"saida": saida}), "application/json")


if __name__ == "__main__":
    print("Conectando na TV:", conectar())
    print(f"Abra http://localhost:{PORTA} no navegador. Ctrl+C para sair.")
    http.server.ThreadingHTTPServer(("0.0.0.0", PORTA), Handler).serve_forever()
