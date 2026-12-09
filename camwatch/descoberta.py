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
    porta_rtsp: int = 554
    canais: int = 1            # > 1 = gravador (DVR/NVR)

    @property
    def eh_gravador(self) -> bool:
        return self.canais > 1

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


def adivinhar_marca(texto: str, portas: list[int] | None = None) -> str:
    t = texto.lower()
    for marca, chaves in {
        "intelbras": ["intelbras"],
        "hikvision": ["hikvision", "hik", "dvrdvs", "webs"],
        "dahua": ["dahua", "dh-"],
        "axis": ["axis"],
    }.items():
        if any(k in t for k in chaves):
            return marca
    # Família Intelbras/Dahua: porta de serviço 37777 ou servidor RTSP "Rtsp Server/x.x".
    if 37777 in (portas or []) or "rtsp server/" in t:
        return "intelbras"
    return "desconhecida"


# ------------------------------------------------------------------- RTSP
def _ler_resposta(s: socket.socket) -> str:
    dados = b""
    while b"\r\n\r\n" not in dados and len(dados) < 65536:
        parte = s.recv(4096)
        if not parte:
            break
        dados += parte
    return dados.decode("latin-1", "ignore")


def _enviar(s: socket.socket, metodo: str, url: str, cseq: int, auth: str = "") -> tuple[int, dict]:
    req = f"{metodo} {url} RTSP/1.0\r\nCSeq: {cseq}\r\nUser-Agent: camwatch\r\n"
    if metodo == "DESCRIBE":
        req += "Accept: application/sdp\r\n"
    if auth:
        req += f"Authorization: {auth}\r\n"
    s.sendall((req + "\r\n").encode())
    resp = _ler_resposta(s)
    linhas = resp.split("\r\n")
    m = re.match(r"RTSP/1\.\d (\d+)", linhas[0] if linhas else "")
    if not m:
        return 0, {}
    cab: dict[str, list[str]] = {}
    for ln in linhas[1:]:
        if ":" in ln:
            k, v = ln.split(":", 1)
            cab.setdefault(k.strip().lower(), []).append(v.strip())
    return int(m.group(1)), cab


def _digest(www: str, usuario: str, senha: str, metodo: str, url: str) -> str:
    campos = {k.lower(): (a or b) for k, a, b in re.findall(r'(\w+)=(?:"([^"]*)"|([^\s,]+))', www)}
    realm, nonce = campos.get("realm", ""), campos.get("nonce", "")
    algoritmo = campos.get("algorithm", "MD5")
    h = (lambda x: hashlib.sha256(x.encode()).hexdigest()) if algoritmo.upper().startswith("SHA-256") \
        else (lambda x: hashlib.md5(x.encode()).hexdigest())
    ha1 = h(f"{usuario}:{realm}:{senha}")
    if algoritmo.lower().endswith("-sess"):
        cnonce_s = uuid.uuid4().hex[:16]
        ha1 = h(f"{ha1}:{nonce}:{cnonce_s}")
    ha2 = h(f"{metodo}:{url}")
    partes = [f'username="{usuario}"', f'realm="{realm}"', f'nonce="{nonce}"', f'uri="{url}"']
    qop = campos.get("qop", "")
    if qop:
        qop = "auth" if "auth" in [q.strip() for q in qop.split(",")] else qop.split(",")[0].strip()
        nc, cnonce = "00000001", uuid.uuid4().hex[:16]
        resp = h(f"{ha1}:{nonce}:{nc}:{cnonce}:{qop}:{ha2}")
        partes += [f"qop={qop}", f"nc={nc}", f'cnonce="{cnonce}"']
    else:
        resp = h(f"{ha1}:{nonce}:{ha2}")
    partes.append(f'response="{resp}"')
    if "algorithm" in campos:
        partes.append(f"algorithm={algoritmo}")
    if "opaque" in campos:
        partes.append(f'opaque="{campos["opaque"]}"')
    return "Digest " + ", ".join(partes)


def testar_rtsp(ip: str, porta: int, caminho: str, usuario: str = "", senha: str = "") -> int:
    """Código RTSP do DESCRIBE: 200 = funcionou, 401 = usuário/senha, 404 = caminho, 0 = sem resposta.

    A autenticação é feita na MESMA conexão: muitas câmeras (Intelbras/Dahua) só aceitam
    a resposta à senha na conexão em que o desafio foi enviado.
    """
    import base64
    url = f"rtsp://{ip}:{porta}{caminho}"
    try:
        with socket.create_connection((ip, porta), timeout=4) as s:
            s.settimeout(4)
            cod, cab = _enviar(s, "DESCRIBE", url, 1)
            if cod != 401 or not usuario:
                return cod
            desafios = cab.get("www-authenticate", [])
            digest = next((d for d in desafios if d.lower().startswith("digest")), None)
            if digest:
                auth = _digest(digest, usuario, senha, "DESCRIBE", url)
            else:
                auth = "Basic " + base64.b64encode(f"{usuario}:{senha}".encode()).decode()
            cod2, _ = _enviar(s, "DESCRIBE", url, 2, auth)
            if cod2 == 0:  # câmera fechou a conexão: tenta numa conexão nova
                with socket.create_connection((ip, porta), timeout=4) as s2:
                    s2.settimeout(4)
                    cod2, _ = _enviar(s2, "DESCRIBE", url, 1, auth)
            return cod2
    except OSError:
        return 0


def servidor_rtsp(ip: str, porta: int) -> str | None:
    try:
        with socket.create_connection((ip, porta), timeout=3) as s:
            s.settimeout(3)
            cod, cab = _enviar(s, "OPTIONS", f"rtsp://{ip}:{porta}/", 1)
        return (cab.get("server") or [""])[0] if cod else None
    except OSError:
        return None


def caminhos_para(marca: str) -> list[str]:
    proprios = list(CAMINHOS.get(marca, []))
    if marca in ("intelbras", "dahua", "hikvision"):
        # Gravador com o canal 1 vazio: procura vídeo nos outros canais.
        proprios += [caminho_canal(marca, c, False) for c in range(2, 17)]
    return proprios + [c for c in CAMINHOS["generico"] if c not in proprios]


def encontrar_url(ip: str, porta: int, marca: str, usuario: str, senha: str) -> tuple[str, str]:
    """Testa os caminhos da marca com um usuário/senha. Retorna (url_sem_senha, situacao)."""
    for caminho in caminhos_para(marca):
        cod = testar_rtsp(ip, porta, caminho, usuario, senha)
        if cod == 200:
            return f"rtsp://{ip}:{porta}{caminho}", "ok"
        if cod == 401:
            # A câmera recusou o usuário/senha. Não insiste (evita bloquear a conta na câmera).
            return f"rtsp://{ip}:{porta}{caminho}", "senha_recusada"
    return "", "caminho_desconhecido"


# --------------------------------------------------------------- DVR / NVR
MARCAS_DVR = {"intelbras": "Intelbras (MHDX, iMHDX, NVD...)", "dahua": "Dahua", "hikvision": "Hikvision"}


def caminho_canal(marca: str, canal: int, principal: bool) -> str:
    """Caminho RTSP de um canal do gravador. principal=True: alta qualidade."""
    if marca == "hikvision":
        return f"/Streaming/Channels/{canal}0{1 if principal else 2}"
    return f"/cam/realmonitor?channel={canal}&subtype={0 if principal else 1}"


def nomes_canais(marca: str, ip: str, usuario: str, senha: str) -> dict[int, str]:
    """Lê o nome que cada canal tem no gravador (Intelbras/Dahua). Vazio se não conseguir."""
    if marca not in ("intelbras", "dahua"):
        return {}
    import requests
    from requests.auth import HTTPDigestAuth
    try:
        r = requests.get(f"http://{ip}/cgi-bin/configManager.cgi",
                         params={"action": "getConfig", "name": "ChannelTitle"},
                         auth=HTTPDigestAuth(usuario, senha), timeout=5)
        if not r.ok:
            return {}
        nomes = {}
        for m in re.finditer(r"ChannelTitle\[(\d+)\]\.Name=(.*)", r.text):
            nome = m.group(2).strip()
            if nome:
                nomes[int(m.group(1)) + 1] = nome
        return nomes
    except Exception:  # noqa: BLE001
        return {}


def ajustar_qualidade(url: str, alta: bool) -> str:
    """Troca entre imagem principal (alta, para reconhecer rostos) e secundária (leve)."""
    if "/cam/realmonitor" in url:
        return re.sub(r"subtype=\d", f"subtype={0 if alta else 1}", url)
    m = re.search(r"/Streaming/Channels/(\d+)0([12])\b", url)
    if m:
        return url[:m.start()] + f"/Streaming/Channels/{m.group(1)}0{1 if alta else 2}" + url[m.end():]
    return url


def _canais_com_video(marca: str, ip: str, porta: int, usuario: str, senha: str,
                      canais: range, parar_no_primeiro: bool = False) -> list[int]:
    """Canais que entregam vídeo (código 200). Canais sem câmera costumam responder erro."""
    ok = []
    for c in canais:
        if testar_rtsp(ip, porta, caminho_canal(marca, c, False), usuario, senha) == 200:
            ok.append(c)
            if parar_no_primeiro:
                break
    return ok


def contar_canais(marca: str, ip: str, porta: int, usuario: str, senha: str) -> int:
    """Quantos canais o aparelho tem (1 = câmera; mais = gravador)."""
    if marca not in ("intelbras", "dahua", "hikvision"):
        return 1
    # 1) Lista de canais lida do próprio gravador (mais confiável).
    nomes = nomes_canais(marca, ip, usuario, senha)
    if len(nomes) > 1:
        return max(len(nomes), max(nomes))
    # 2) Testa os canais: qualquer canal acima do 1 com vídeo = gravador.
    #    (canais sem câmera ligada respondem erro, por isso não basta testar o canal 2)
    com_video = _canais_com_video(marca, ip, porta, usuario, senha, range(2, 17))
    if not com_video:
        return 1
    # Sem a lista do gravador, assume 16 (o mais comum); canais vazios só aparecem "Sem imagem".
    n = max(16, max(com_video))
    for c in (32, 64):
        if not _canais_com_video(marca, ip, porta, usuario, senha, range(n + 1, c + 1), True):
            break
        n = c
    return n


def testar_gravador(marca: str, ip: str, porta: int, usuario: str, senha: str) -> str:
    """Testa usuário/senha no gravador. Retorna ok | senha_recusada | caminho_desconhecido | sem_resposta.

    Tenta vários canais, porque o canal 1 pode estar sem câmera ligada.
    """
    respostas = set()
    for c in range(1, 17):
        cod = testar_rtsp(ip, porta, caminho_canal(marca, c, False), usuario, senha)
        if cod == 200:
            return "ok"
        if cod == 401:
            return "senha_recusada"
        if cod == 0 and c == 1:
            return "sem_resposta"
        respostas.add(cod)
    return "caminho_desconhecido"


# ---------------------------------------------------------------- principal
def descobrir(rede: str | None = None, credenciais: list[tuple[str, str]] | None = None,
              log=print) -> list[Dispositivo]:
    rede = rede or rede_padrao()
    credenciais = credenciais or [("admin", "admin")]
    log(f"Procurando câmeras ONVIF na rede ...")
    onvif = onvif_descobrir()
    log(f"  {len(onvif)} responderam ao ONVIF")
    rede_obj = ipaddress.ip_network(rede, strict=False)
    portas_busca = PORTAS if rede_obj.num_addresses <= 1024 else [554, 37777, 80]  # rede grande: mais rápido
    log(f"Varrendo a rede {rede} ({rede_obj.num_addresses} endereços, portas "
        f"{', '.join(map(str, portas_busca))}) ...")
    abertos = varrer(rede, portas_busca)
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
            d.marca = adivinhar_marca(texto_marca, portas)
            resultado.append(d)
            continue
        d.marca = adivinhar_marca(texto_marca, portas)
        d.porta_rtsp = porta_rtsp
        d.situacao = "caminho_desconhecido"
        # 1º sem senha; se a câmera pedir senha, testa cada usuário/senha informado.
        url, sit = encontrar_url(ip, porta_rtsp, d.marca, "", "")
        if sit == "ok":
            d.url_rtsp, d.situacao = url, "ok"
        elif sit == "senha_recusada":
            d.url_rtsp, d.situacao = url, "precisa_senha"
            for u, sn in credenciais:
                url2, sit2 = encontrar_url(ip, porta_rtsp, d.marca, u, sn)
                if sit2 == "ok":
                    d.url_rtsp, d.usuario, d.senha, d.situacao = url2, u, sn, "ok"
                    break
        if d.situacao == "ok":
            d.canais = contar_canais(d.marca, ip, porta_rtsp, d.usuario, d.senha)
        tipo = f"gravador {d.canais} canais" if d.eh_gravador else "câmera"
        log(f"  {ip:15s} {d.marca:10s} {tipo:20s} {d.situacao:20s} {d.url_rtsp}")
        resultado.append(d)
    return resultado
