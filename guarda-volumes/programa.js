// Ponto de entrada do programa GuardaVolumesHMP.exe
//
//   GuardaVolumesHMP.exe                 inicia (escondido) e abre o navegador;
//                                        se já estiver rodando, só abre o navegador
//   GuardaVolumesHMP.exe --segundo-plano inicia sem abrir o navegador (usado ao ligar o Windows)
//   GuardaVolumesHMP.exe --parar         para o sistema
//   GuardaVolumesHMP.exe --remover-atalhos  remove os atalhos (Área de Trabalho, Menu Iniciar, Inicializar)
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const util = require('node:util');
const { spawn, spawnSync } = require('node:child_process');
const { ehPrograma, PASTA, PASTA_DADOS } = require('./caminhos');

const NOME = 'Guarda Volumes HMP';
const PORT = Number(process.env.PORT) || 3000;
const URL_LOCAL = `http://localhost:${PORT}`;
const WINDOWS = process.platform === 'win32';
const args = process.argv.slice(2).map((a) => a.toLowerCase());

fs.mkdirSync(PASTA_DADOS, { recursive: true });

// Como programa (sem janela), as mensagens vão para dados\servidor.log
if (ehPrograma) {
  const arquivoLog = path.join(PASTA_DADOS, 'servidor.log');
  try {
    if (fs.statSync(arquivoLog).size > 5 * 1024 * 1024) fs.renameSync(arquivoLog, arquivoLog + '.antigo');
  } catch {}
  const log = fs.createWriteStream(arquivoLog, { flags: 'a' });
  const escrever = (...a) => log.write(`[${new Date().toLocaleString('pt-BR')}] ${util.format(...a)}\n`);
  console.log = console.info = console.warn = console.error = escrever;
  process.removeAllListeners('warning');
  process.on('warning', (w) => escrever('aviso:', w.message));
  process.on('uncaughtException', (e) => {
    escrever('ERRO:', e && e.stack ? e.stack : e);
    mensagem(`O ${NOME} encontrou um erro e foi fechado.\n\n${e && e.message ? e.message : e}\n\nDetalhes em dados\\servidor.log`, 'erro');
    process.exit(1);
  });
}

// ---------- ajudantes do Windows ----------

function powershell(script, { esperar = true } = {}) {
  const parametros = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden',
    '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')];
  if (!esperar) {
    spawn('powershell.exe', parametros, { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    return null;
  }
  return spawnSync('powershell.exe', parametros, { encoding: 'utf8', windowsHide: true, timeout: 120000 });
}

const ps = (s) => "'" + String(s).replace(/'/g, "''") + "'";

// Caixa de mensagem do Windows. tipo: info | erro | pergunta (devolve true para "Sim")
function mensagem(texto, tipo = 'info') {
  if (!WINDOWS) {
    console.log(`[${tipo}] ${texto}`);
    return true;
  }
  const botoes = tipo === 'pergunta' ? 4 : 0; // 4 = Sim/Não
  const icone = { info: 64, erro: 16, pergunta: 32 }[tipo] || 64;
  const r = powershell(`$w = New-Object -ComObject WScript.Shell; $r = $w.Popup(${ps(texto)}, 0, ${ps(NOME)}, ${botoes + icone} + 4096); Write-Output $r`);
  return tipo !== 'pergunta' || (r && String(r.stdout).trim() === '6'); // 6 = Sim
}

function abrirNavegador(url = URL_LOCAL) {
  if (WINDOWS) spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  else if (process.platform === 'darwin') spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
  else spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
}

function jaEstaRodando() {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${PORT}/api/status`, { timeout: 1500 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.on('error', () => resolve(false));
  });
}

const PID_FILE = path.join(PASTA_DADOS, 'servidor.pid');
function pidSalvo() {
  try {
    const pid = Number(fs.readFileSync(PID_FILE, 'utf8').trim());
    if (!pid) return null;
    process.kill(pid, 0); // só testa se o processo existe
    return pid;
  } catch {
    return null;
  }
}

// Atalhos: Área de Trabalho, Menu Iniciar e Inicializar (iniciar junto com o Windows)
const MARCA_ATALHOS = path.join(PASTA_DADOS, '.atalhos-criados');
function scriptAtalhos(remover) {
  const exe = process.execPath;
  return `
$ErrorActionPreference = 'Stop'
$w = New-Object -ComObject WScript.Shell
$desk = [Environment]::GetFolderPath('Desktop')
$menu = Join-Path ([Environment]::GetFolderPath('Programs')) ${ps(NOME)}
$init = [Environment]::GetFolderPath('Startup')
$lista = @(
  @{ Arq = (Join-Path $desk ${ps(NOME + '.lnk')}); Args = ''; Desc = 'Abrir o ${NOME}' },
  @{ Arq = (Join-Path $menu ${ps(NOME + '.lnk')}); Args = ''; Desc = 'Abrir o ${NOME}' },
  @{ Arq = (Join-Path $menu ${ps('Parar ' + NOME + '.lnk')}); Args = '--parar'; Desc = 'Parar o ${NOME}' },
  @{ Arq = (Join-Path $init ${ps(NOME + '.lnk')}); Args = '--segundo-plano'; Desc = 'Iniciar o ${NOME} com o Windows' }
)
${remover
    ? `foreach ($a in $lista) { if (Test-Path -LiteralPath $a.Arq) { Remove-Item -LiteralPath $a.Arq -Force } }
if ((Test-Path -LiteralPath $menu) -and -not (Get-ChildItem -LiteralPath $menu)) { Remove-Item -LiteralPath $menu -Force }`
    : `New-Item -ItemType Directory -Force -Path $menu | Out-Null
foreach ($a in $lista) {
  $s = $w.CreateShortcut($a.Arq)
  $s.TargetPath = ${ps(exe)}
  $s.Arguments = $a.Args
  $s.WorkingDirectory = ${ps(PASTA)}
  $s.IconLocation = ${ps(exe + ',0')}
  $s.Description = $a.Desc
  $s.Save()
}`}
`;
}

function criarAtalhos() {
  if (!WINDOWS || !ehPrograma || fs.existsSync(MARCA_ATALHOS)) return;
  const r = powershell(scriptAtalhos(false));
  if (r && r.status === 0) {
    fs.writeFileSync(MARCA_ATALHOS, new Date().toISOString());
    console.log('Atalhos criados (Área de Trabalho, Menu Iniciar e Inicializar).');
  } else {
    console.error('Não foi possível criar os atalhos:', r && (r.stderr || r.error));
  }
}

// ---------- comandos ----------

async function principal() {
  if (args.includes('--parar')) {
    const pid = pidSalvo();
    if (!pid && !(await jaEstaRodando())) return mensagem(`O ${NOME} não está rodando.`);
    if (!mensagem(`Parar o ${NOME}?\n\nNinguém conseguirá usar o sistema até ele ser aberto de novo.`, 'pergunta')) return;
    if (pid) {
      try { process.kill(pid); } catch {}
    }
    try { fs.unlinkSync(PID_FILE); } catch {}
    return mensagem(`${NOME} parado.`);
  }

  if (args.includes('--remover-atalhos')) {
    if (WINDOWS) powershell(scriptAtalhos(true));
    try { fs.unlinkSync(MARCA_ATALHOS); } catch {}
    return mensagem('Atalhos removidos. O sistema não vai mais iniciar com o Windows.');
  }

  const segundoPlano = args.includes('--segundo-plano');

  if (await jaEstaRodando()) {
    if (!segundoPlano) abrirNavegador();
    return;
  }

  criarAtalhos();

  require('./server').iniciar({
    aoIniciar: (url) => {
      if (!segundoPlano) abrirNavegador(url);
    },
    portaOcupada: () => {
      mensagem(`A porta ${PORT} está sendo usada por outro programa, então o ${NOME} não conseguiu iniciar.`, 'erro');
      process.exit(1);
    },
  });
}

principal().catch((e) => {
  console.error(e);
  mensagem(`Erro ao iniciar o ${NOME}:\n\n${e.message}`, 'erro');
  process.exit(1);
});
