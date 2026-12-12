// Campeonato da Torcida: liga a sua live do TikTok ao jogo.
// Uso: node servidor.mjs SEU_USUARIO      (ou: node servidor.mjs --teste)
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, writeFile, appendFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const PORTA = 8787;
const PASTA = dirname(fileURLToPath(import.meta.url));
const arg = (process.argv[2] || '').trim().replace(/^@/, '');
const TESTE = arg === '--teste';

if (!arg) {
  console.log('\nInforme seu usuário do TikTok. Exemplo:  node servidor.mjs meuusuario\n');
  process.exit(1);
}

/* ---------- página do jogo + canal de eventos ---------- */
const clientes = new Set();
function enviar(ev) {
  const linha = `data: ${JSON.stringify(ev)}\n\n`;
  for (const res of clientes) res.write(linha);
}
function status(texto, ok = false) {
  console.log(`[${new Date().toLocaleTimeString('pt-BR')}] ${texto}`);
  enviar({ type: 'status', text: texto, ok });
}

http.createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/campeao') {
    let corpo = '';
    req.on('data', c => { corpo += c; if (corpo.length > 20e6) req.destroy(); });
    req.on('end', async () => {
      try {
        const r = JSON.parse(corpo);
        const pasta = join(PASTA, 'campeoes');
        await mkdir(pasta, { recursive: true });
        const quando = new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '_');
        const base = `T${Number(r.temporada) || 0}_${String(r.sigla || 'TIME').replace(/[^A-Z0-9]/gi, '')}_${quando}`;
        await writeFile(join(pasta, base + '.txt'), String(r.texto || ''), 'utf8');
        const png = String(r.imagem || '').match(/^data:image\/png;base64,(.+)$/);
        if (png) await writeFile(join(pasta, base + '.png'), Buffer.from(png[1], 'base64'));
        await appendFile(join(pasta, 'HISTORICO.md'), `## Temporada ${r.temporada}: ${r.time} (${r.data})\n\n${r.texto}\n\n---\n\n`, 'utf8');
        console.log(`\n🏆 Campeão salvo: campeoes\\${base}.png e .txt (texto pronto pra postar)\n`);
        res.writeHead(200); res.end('ok');
      } catch (e) {
        console.log('  aviso: não consegui salvar o campeão:', e.message);
        res.writeHead(400); res.end();
      }
    });
    return;
  }
  if (req.url.startsWith('/eventos')) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write(`data: ${JSON.stringify({ type: 'status', text: ultimoStatus, ok: conectado })}\n\n`);
    clientes.add(res);
    req.on('close', () => clientes.delete(res));
    return;
  }
  const som = decodeURIComponent(req.url.split('?')[0]).match(/^\/(sons|escudos)\/([A-Za-z0-9_-]+\.(mp3|wav|ogg|png|webp))$/);
  if (som) {
    try {
      const dados = await readFile(join(PASTA, som[1], som[2]));
      res.writeHead(200, { 'Content-Type': { mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', png: 'image/png', webp: 'image/webp' }[som[3]], 'Cache-Control': 'max-age=3600' });
      res.end(dados);
    } catch { res.writeHead(404); res.end(); }
    return;
  }
  try {
    const html = await readFile(join(PASTA, 'index.html'));
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(html);
  } catch {
    res.writeHead(500); res.end('index.html não encontrado ao lado do servidor.mjs');
  }
}).listen(PORTA, '127.0.0.1', () => {
  console.log(`\nJogo aberto em: http://localhost:${PORTA}/#limpo`);
  console.log('Deixe esta janela aberta durante a live. Para parar: feche a janela ou aperte Ctrl+C.\n');
  if (process.platform === 'win32' && !process.argv.includes('--sem-janela')) {
    // abre o jogo numa janela própria do Edge, no tamanho vertical, para capturar no LIVE Studio
    spawn('cmd', ['/c', 'start', '""', 'msedge', `--app=http://localhost:${PORTA}/#limpo`, '--window-size=540,990', '--autoplay-policy=no-user-gesture-required'], { detached: true, stdio: 'ignore' }).unref();
  }
});

// mantém a conexão do navegador viva
setInterval(() => { for (const res of clientes) res.write(': ping\n\n'); }, 15000);

let ultimoStatus = 'Iniciando…', conectado = false;
function setStatus(t, ok = false) { ultimoStatus = t; conectado = ok; status(t, ok); }

/* ---------- modo de teste (sem TikTok) ---------- */
if (TESTE) {
  setStatus('MODO TESTE: eventos falsos chegando pelo servidor', true);
  const nomes = ['teste_ana', 'teste_bruno', 'teste_carla', 'teste_davi'];
  let n = 0;
  setInterval(() => {
    const u = nomes[n % nomes.length]; n++;
    if (n % 7 === 0) enviar({ type: 'gift', user: u, gift: 'Rosa', diamonds: 1, count: 3 });
    else if (n % 3 === 0) enviar({ type: 'like', user: u, count: 10 });
    else enviar({ type: 'comment', user: u, text: String(1 + (n % 20)) });
  }, 800);
} else {
  conectarTikTok();
}

/* ---------- conexão com a live ---------- */
async function conectarTikTok() {
  let lib;
  try {
    lib = await import('tiktok-live-connector');
  } catch {
    console.log('\nFaltou instalar as dependências. Rode primeiro:  npm install\n');
    process.exit(1);
  }
  const { TikTokLiveConnection, WebcastEvent, ControlEvent } = lib;
  const live = new TikTokLiveConnection(arg, { enableExtendedGiftInfo: false });
  const nome = d => d?.user?.uniqueId || d?.user?.nickname || 'anonimo';

  live.on(WebcastEvent.CHAT, d => enviar({ type: 'comment', user: nome(d), text: d.comment || '' }));
  live.on(WebcastEvent.LIKE, d => enviar({ type: 'like', user: nome(d), count: d.likeCount || 1 }));
  live.on(WebcastEvent.FOLLOW, d => enviar({ type: 'follow', user: nome(d) }));
  live.on(WebcastEvent.SHARE, d => enviar({ type: 'share', user: nome(d) }));
  live.on(WebcastEvent.GIFT, d => {
    const g = d.giftDetails || {};
    if (g.giftType === 1 && !d.repeatEnd) return;   // sequência ainda em andamento: conta só no final
    const ev = { type: 'gift', user: nome(d), gift: g.giftName || 'presente', diamonds: g.diamondCount || 1, count: d.repeatCount || 1 };
    console.log(`  presente: ${ev.user} → ${ev.gift} x${ev.count} (${ev.diamonds} diamantes cada)`);
    enviar(ev);
  });
  live.on(ControlEvent.DISCONNECTED, () => { setStatus('Live desconectada. Tentando de novo em 15s…'); tentarDepois(15); });
  live.on(WebcastEvent.STREAM_END, () => { setStatus('A live terminou. Esperando você entrar ao vivo de novo…'); tentarDepois(30); });
  live.on(ControlEvent.ERROR, e => console.log('  aviso:', e?.info || e?.exception?.message || e));

  let agendado = null;
  function tentarDepois(s) {
    if (agendado) return;
    agendado = setTimeout(() => { agendado = null; conectar(); }, s * 1000);
  }
  async function conectar() {
    setStatus(`Conectando na live de @${arg}…`);
    try {
      const st = await live.connect();
      setStatus(`Conectado na live de @${arg} (sala ${st.roomId})`, true);
    } catch (e) {
      const msg = String(e?.message || e);
      if (/offline|not live|UserOffline/i.test(msg + (e?.name || ''))) setStatus(`@${arg} ainda não está ao vivo. Tentando de novo em 30s…`);
      else setStatus(`Ainda não conectou. Confira se você já está AO VIVO e se o usuário @${arg} está certo. Tentando de novo em 30s… (detalhe: ${msg.slice(0, 80)})`);
      tentarDepois(30);
    }
  }
  conectar();
}
