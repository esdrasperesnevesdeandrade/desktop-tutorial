"""Descoberta de câmeras IP na rede local.

1. ONVIF WS-Discovery (multicast): a maioria das câmeras IP responde.
2. Varredura das portas de vídeo (RTSP 554/8554 e portas de marcas comuns).
3. Teste de caminhos RTSP conhecidos de cada marca com os usuários/senhas informados.

Use somente na rede do hospital, com autorização da TI.
"""
from __future__ import annotations

import hashlib
import ipaddress
import re
import socket
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from urllib.parse import quote, urlparse

PORTAS = [554, 8554, 80, 8000, 8080, 37777, 34567]

# Caminhos RTSP comuns. {canal} = 1. Primeiro o stream principal, depois o secundário.
CAMINHOS = {
    "intelbras": ["/cam/realmonitor?channel=1&subtype=0", "/cam/realmonitor?channel=1&subtype=1"],
    "dahua": ["/cam/realmonitor?channel=1&subtype=0", "/cam/realmonitor?channel=1&subtype=1"],
    "hikvision": ["/Streaming/Channels/101", "/Streaming/Channels/102", "/h264/ch1/main/av_stream"],
    "axis": ["/axis-media/media.amp"],
    "generico": ["/", "/live", "/stream1", "/h264", "/live/ch00_0", "/onvif1", "/11", "/video1",
                 "/cam/realmonitor?channel=1&subtype=0", "/Streaming/Channels/101"],
}


@dataclass
class Dispositivo:
    ip: str
    portas: list[int] = field(default_factory=list)
    onvif: bool = False
    marca: str = "desconhecida"
    modelo: str = ""
    servidor_rtsp: str = ""
    url_rtsp: str = ""         # URL que funcionou (sem senha)
    usuario: str = ""
    senha: str = ""
    situacao: str = ""         # ok | precisa_senha | caminho_desconhecido | sem_rtsp

    def url_com_senha(self) -> str:
        if not self.url_rtsp:
            return ""
        if not self.usuario:
            return self.url_rtsp
        u = urlparse(self.url_rtsp)
        cred = f"{quote(self.usuario, safe='')}:{quote(self.senha, safe='')}@"
        return self.url_rtsp.replace(f"{u.scheme}://", f"{u.scheme}://{cred}", 1)


# ---------------------------------------------------------------------- rede
def ip_local() -> str:
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


def rede_padrao() -> str:
    return str(ipaddress.ip_network(f"{ip_local()}/24", strict=False))


# -------------------------------------------------------------------- ONVIF
_PROBE = """<?xml version="1.0" encoding="UTF-8"?>
<e:Envelope xmlns:e="http://www.w3.org/2003/05/soap-envelope"
 xmlns:w="http://schemas.xmlsoap.org/ws/2004/08/addressing"
 xmlns:d="http://schemas.xmlsoap.org/ws/2005/04/discovery"
 xmlns:dn="http://www.onvif.org/ver10/network/wsdl">
<e:Header><w:MessageID>uuid:{id}</w:MessageID>
<w:To e:mustUnderstand="true">urn:schemas-xmlsoap-org:ws:2005:04:discovery</w:To>
<w:Action e:mustUnderstand="true">http://schemas.xmlsoap.org/ws/2005/04/discovery/Probe</w:Action>
</e:Header><e:Body><d:Probe><d:Types>dn:NetworkVideoTransmitter</d:Types></d:Probe></e:Body></e:Envelope>"""


def onvif_descobrir(tempo: float = 3.0) -> dict[str, dict]:
    achados: dict[str, dict] = {}
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_UDP)
    s.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_TTL, 2)
    s.settimeout(tempo)
    try:
        s.sendto(_PROBE.format(id=uuid.uuid4()).encode(), ("239.255.255.250", 3702))
        while True:
            try:
                dados, (ip, _) = s.recvfrom(65535)
            except socket.timeout:
                break
            txt = dados.decode("utf-8", "ignore")
            escopos = " ".join(re.findall(r"Scopes>([^<]*)<", txt))
            info = {"escopos": escopos}
            m = re.search(r"onvif://www\.onvif\.org/hardware/(\S+)", escopos)
            if m:
                info["modelo"] = m.group(1)
            m = re.search(r"onvif://www\.onvif\.org/name/(\S+)", escopos)
            if m:
                info["nome"] = m.group(1)
            achados[ip] = info
    except OSError:
        pass
    finally:
        s.close()
    return achados


# ----------------------------------------------------------------- portas
def _porta_aberta(ip: str, porta: int, tempo: float = 0.5) -> bool:
    try:
        with socket.create_connection((ip, porta), timeout=tempo):
            return True
    except OSError:
        return False


def varrer(rede: str, portas=PORTAS, threads: int = 128) -> dict[str, list[int]]:
    hosts = [str(h) for h in ipaddress.ip_network(rede, strict=False).hosts()]
    alvos = [(h, p) for h in hosts for p in portas]
    abertos: dict[str, list[int]] = {}
    with ThreadPoolExecutor(threads) as ex:
        for (h, p), ok in zip(alvos, ex.map(lambda a: _porta_aberta(*a), alvos)):
            if ok:
                abertos.setdefault(h, []).append(p)
    return abertos


def _http_banner(ip: str, porta: int) -> str:
    try:
        with socket.create_connection((ip, porta), timeout=1.5) as s:
            s.sendall(f"GET / HTTP/1.0\r\nHost: {ip}\r\n\r\n".encode())
            s.settimeout(1.5)
            return s.recv(4096).decode("latin-1", "ignore").lower()
    except OSError:
        return ""


def adivinhar_marca(texto: str) -> str:
    t = texto.lower()
    for marca, chaves in {
        "intelbras": ["intelbras"],
        "hikvision": ["hikvision", "hik", "dvrdvs", "webs"],
        "dahua": ["dahua", "dh-"],
        "axis": ["axis"],
    }.items():
        if any(k in t for k in chaves):
            return marca
    return "desconhecida"


# ------------------------------------------------------------------- RTSP
def _rtsp(ip: str, porta: int, metodo: str, url: str, cseq: int, auth: str = "") -> tuple[int, dict]:
    req = f"{metodo} {url} RTSP/1.0\r\nCSeq: {cseq}\r\nUser-Agent: camwatch\r\n"
    if metodo == "DESCRIBE":
        req += "Accept: application/sdp\r\n"
    if auth:
        req += f"Authorization: {auth}\r\n"
    req += "\r\n"
    with socket.create_connection((ip, porta), timeout=3) as s:
        s.sendall(req.encode())
        s.settimeout(3)
        resp = s.recv(8192).decode("latin-1", "ignore")
    linhas = resp.split("\r\n")
    m = re.match(r"RTSP/1\.\d (\d+)", linhas[0] if linhas else "")
    if not m:
        return 0, {}
    cab = {}
    for ln in linhas[1:]:
        if ":" in ln:
            k, v = ln.split(":", 1)
            cab.setdefault(k.strip().lower(), v.strip())
    return int(m.group(1)), cab


def _digest(cab_www: str, usuario: str, senha: str, metodo: str, url: str) -> str:
    campos = dict(re.findall(r'(\w+)="?([^",]*)"?', cab_www))
    ha1 = hashlib.md5(f"{usuario}:{campos.get('realm', '')}:{senha}".encode()).hexdigest()
    ha2 = hashlib.md5(f"{metodo}:{url}".encode()).hexdigest()
    resp = hashlib.md5(f"{ha1}:{campos.get('nonce', '')}:{ha2}".encode()).hexdigest()
    return (f'Digest username="{usuario}", realm="{campos.get("realm", "")}", '
            f'nonce="{campos.get("nonce", "")}", uri="{url}", response="{resp}"')


def testar_rtsp(ip: str, porta: int, caminho: str, usuario: str = "", senha: str = "") -> int:
    """Retorna o código RTSP do DESCRIBE (200 = funcionou, 401 = senha, 404 = caminho)."""
    import base64
    url = f"rtsp://{ip}:{porta}{caminho}"
    try:
        cod, cab = _rtsp(ip, porta, "DESCRIBE", url, 1)
        if cod == 401 and usuario:
            www = cab.get("www-authenticate", "")
            if www.lower().startswith("digest"):
                auth = _digest(www, usuario, senha, "DESCRIBE", url)
            else:
                auth = "Basic " + base64.b64encode(f"{usuario}:{senha}".encode()).decode()
            cod, _ = _rtsp(ip, porta, "DESCRIBE", url, 2, auth)
        return cod
    except OSError:
        return 0


def servidor_rtsp(ip: str, porta: int) -> str | None:
    try:
        cod, cab = _rtsp(ip, porta, "OPTIONS", f"rtsp://{ip}:{porta}/", 1)
        return cab.get("server", "") if cod else None
    except OSError:
        return None


# ---------------------------------------------------------------- principal
def descobrir(rede: str | None = None, credenciais: list[tuple[str, str]] | None = None,
              log=print) -> list[Dispositivo]:
    rede = rede or rede_padrao()
    credenciais = credenciais or [("admin", "admin")]
    log(f"Procurando câmeras ONVIF na rede ...")
    onvif = onvif_descobrir()
    log(f"  {len(onvif)} responderam ao ONVIF")
    log(f"Varrendo a rede {rede} (portas {', '.join(map(str, PORTAS))}) ...")
    abertos = varrer(rede)
    ips = sorted(set(abertos) | set(onvif), key=lambda i: tuple(int(x) for x in i.split(".")))
    resultado = []
    for ip in ips:
        portas = abertos.get(ip, [])
        d = Dispositivo(ip=ip, portas=portas, onvif=ip in onvif)
        info = onvif.get(ip, {})
        d.modelo = info.get("modelo", "")
        texto_marca = info.get("escopos", "")
        for p in (80, 8080, 8000):
            if p in portas:
                texto_marca += _http_banner(ip, p)
        portas_rtsp = [p for p in (554, 8554) if p in portas] or ([554] if d.onvif else [])
        if not portas_rtsp and not d.onvif:
            continue  # não parece câmera
        for p in portas_rtsp:
            srv = servidor_rtsp(ip, p)
            if srv is not None:
                d.servidor_rtsp = srv
                texto_marca += " " + srv
                porta_rtsp = p
                break
        else:
            d.situacao = "sem_rtsp"
            d.marca = adivinhar_marca(texto_marca)
            resultado.append(d)
            continue
        d.marca = adivinhar_marca(texto_marca)
        caminhos = CAMINHOS.get(d.marca, []) + [c for c in CAMINHOS["generico"]
                                                 if c not in CAMINHOS.get(d.marca, [])]
        d.situacao = "caminho_desconhecido"
        for caminho in caminhos:
            cod = testar_rtsp(ip, porta_rtsp, caminho)
            if cod == 200:
                d.url_rtsp, d.situacao = f"rtsp://{ip}:{porta_rtsp}{caminho}", "ok"
                break
            if cod == 401:
                for u, s in credenciais:
                    if testar_rtsp(ip, porta_rtsp, caminho, u, s) == 200:
                        d.url_rtsp, d.usuario, d.senha, d.situacao = (
                            f"rtsp://{ip}:{porta_rtsp}{caminho}", u, s, "ok")
                        break
                else:
                    # A câmera pede senha e nenhuma das informadas funcionou.
                    d.situacao = "precisa_senha"
                    d.url_rtsp = f"rtsp://{ip}:{porta_rtsp}{caminho}"
                break
        log(f"  {ip:15s} {d.marca:12s} {d.situacao:22s} {d.url_rtsp}")
        resultado.append(d)
    return resultado
