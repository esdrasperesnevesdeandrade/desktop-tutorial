// Gera os programas do GuardaFácil:
//   dist/GuardaFacil/GuardaFacil.exe   (vai para o hospital)
//   dist/Ativador/AtivadorGuardaFacil.exe      (fica SÓ com o proprietário)
//
// Uso (dentro da pasta build):
//   npm install
//   node construir.js [--chave caminho/para/chave-privada.pem] [--linux]
//
// --linux gera também versões para Linux, usadas só para testar o pacote neste ambiente.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const esbuild = require('esbuild');
const { inject } = require('postject');
const JavaScriptObfuscator = require('javascript-obfuscator');

const RAIZ = path.resolve(__dirname, '..');
const DIST = path.join(__dirname, 'dist');
const TMP = path.join(__dirname, 'dist', '.tmp');
const CACHE = path.join(__dirname, 'cache');
const VERSAO_NODE = '22.23.5';
const SHA_NODE_EXE = '247e9693d316da9857e44990e5e11709f596f18112251b8026ec6eed80bdf38a'; // nodejs.org SHASUMS256
const FUSE = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2';
const VERSAO_APP = require(path.join(RAIZ, 'package.json')).version;

const args = process.argv.slice(2);
const argChave = args.includes('--chave') ? args[args.indexOf('--chave') + 1] : null;
const linux = args.includes('--linux');

function passo(msg) {
  console.log('• ' + msg);
}

function nodeExeWindows() {
  const exe = path.join(CACHE, 'package', 'bin', 'node.exe');
  if (!fs.existsSync(exe)) {
    passo(`baixando o Node.js ${VERSAO_NODE} para Windows`);
    fs.mkdirSync(CACHE, { recursive: true });
    execFileSync('npm', ['pack', `node-win-x64@${VERSAO_NODE}`], { cwd: CACHE, stdio: 'ignore' });
    execFileSync('tar', ['-xzf', `node-win-x64-${VERSAO_NODE}.tgz`], { cwd: CACHE });
  }
  const sha = crypto.createHash('sha256').update(fs.readFileSync(exe)).digest('hex');
  if (sha !== SHA_NODE_EXE) throw new Error('node.exe não confere com o publicado pelo Node.js. Abortando.');
  return exe;
}

async function empacotar(entrada, nome) {
  const saida = path.join(TMP, nome + '.cjs');
  await esbuild.build({
    entryPoints: [path.join(RAIZ, entrada)],
    outfile: saida,
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'cjs',
    minify: true,
    legalComments: 'none',
    logLevel: 'warning',
  });
  // Ofusca o código empacotado: embaralha nomes, codifica textos e embaralha o fluxo.
  // Mesmo que alguém extraia o conteúdo do .exe, o código fica muito difícil de ler.
  passo(`ofuscando ${nome}`);
  const original = fs.readFileSync(saida, 'utf8');
  const ofuscado = JavaScriptObfuscator.obfuscate(original, {
    compact: true,
    target: 'node',
    controlFlowFlattening: true,
    controlFlowFlatteningThreshold: 0.6,
    deadCodeInjection: true,
    deadCodeInjectionThreshold: 0.2,
    stringArray: true,
    stringArrayEncoding: ['base64'],
    stringArrayThreshold: 0.75,
    splitStrings: true,
    splitStringsChunkLength: 8,
    identifierNamesGenerator: 'mangled',
    numbersToExpressions: true,
    simplify: true,
    selfDefending: true,
    disableConsoleOutput: false,
    renameGlobals: false,
  }).getObfuscatedCode();
  fs.writeFileSync(saida, ofuscado);
  return saida;
}

function arquivosPublicos() {
  const assets = {};
  const pasta = path.join(RAIZ, 'public');
  for (const f of fs.readdirSync(pasta)) {
    if (fs.statSync(path.join(pasta, f)).isFile()) assets['public/' + f] = path.join(pasta, f);
  }
  return assets;
}

function gerarBlob(script, nome, assets) {
  const config = path.join(TMP, nome + '.sea.json');
  const blob = path.join(TMP, nome + '.blob');
  fs.writeFileSync(
    config,
    JSON.stringify({ main: script, output: blob, disableExperimentalSEAWarning: true, useSnapshot: false, useCodeCache: false, assets })
  );
  execFileSync(process.execPath, ['--experimental-sea-config', config], { stdio: 'ignore' });
  return fs.readFileSync(blob);
}

async function aplicarIconeEVersao(arquivo, descricao) {
  const ResEdit = await import('resedit');
  const exe = ResEdit.NtExecutable.from(fs.readFileSync(arquivo), { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(exe);

  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname, 'icone.ico')));
  const grupos = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const id = grupos.length ? grupos[0].id : 1;
  const lang = grupos.length ? grupos[0].lang : 1033;
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, id, lang, ico.icons.map((i) => i.data));

  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0] || ResEdit.Resource.VersionInfo.createEmpty();
  const [ma, mi, pa] = VERSAO_APP.split('.').map(Number);
  const idiomas = vi.getAllLanguagesForStringValues();
  for (const l of idiomas.length ? idiomas : [{ lang: 1033, codepage: 1200 }]) {
    vi.setStringValues(l, {
      ProductName: 'GuardaFácil',
      FileDescription: descricao,
      CompanyName: 'Esdras Peres Neves de Andrade',
      LegalCopyright: 'Desenvolvido por Esdras Peres Neves de Andrade. Uso licenciado; cópia não autorizada.',
      OriginalFilename: path.basename(arquivo),
      InternalName: path.basename(arquivo, '.exe'),
      ProductVersion: VERSAO_APP,
      FileVersion: VERSAO_APP,
    });
  }
  vi.setFileVersion(ma, mi, pa, 0);
  vi.setProductVersion(ma, mi, pa, 0);
  vi.outputToResourceEntries(res.entries);

  res.outputResource(exe);
  fs.writeFileSync(arquivo, Buffer.from(exe.generate()));
}

// Faz o .exe abrir sem janela preta (subsistema "Windows GUI" em vez de "console")
function semJanela(arquivo) {
  const b = fs.readFileSync(arquivo);
  const pe = b.readUInt32LE(0x3c);
  if (b.toString('latin1', pe, pe + 4) !== 'PE\0\0') throw new Error('não é um executável do Windows');
  const opcional = pe + 24;
  b.writeUInt16LE(2, opcional + 68); // IMAGE_SUBSYSTEM_WINDOWS_GUI
  fs.writeFileSync(arquivo, b);
}

async function montar({ base, destino, entrada, nome, assets, descricao, gui, windows }) {
  passo(`montando ${path.relative(DIST, destino)}`);
  const script = await empacotar(entrada, nome);
  const blob = gerarBlob(script, nome, assets);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.copyFileSync(base, destino);
  fs.chmodSync(destino, 0o755);
  if (windows) await aplicarIconeEVersao(destino, descricao);
  await inject(destino, 'NODE_SEA_BLOB', blob, { sentinelFuse: FUSE });
  if (windows && gui) semJanela(destino);
}

const LEIA_ME_HOSPITAL = `GUARDAFÁCIL — Controle de Guarda-Volumes
========================================
Desenvolvido por Esdras Peres Neves de Andrade

COMO INSTALAR
1. Copie esta pasta para C:\\GuardaFacil (evite a Área de Trabalho e o OneDrive).
2. Dê dois cliques em GuardaFacil.exe.
   - Se o Windows mostrar "O Windows protegeu o computador", clique em
     "Mais informações" e depois em "Executar assim mesmo".
3. O sistema abre no navegador. Na primeira vez aparece a tela "Ativar o sistema"
   com o CÓDIGO DESTE COMPUTADOR. Envie esse código ao responsável pelo sistema,
   cole a chave de ativação recebida e defina a senha do proprietário.

DEPOIS DE INSTALADO
- Na primeira execução são criados os atalhos:
    * "GuardaFácil" na Área de Trabalho e no Menu Iniciar
    * "Parar GuardaFácil" no Menu Iniciar
    * inicialização automática junto com o Windows
- O sistema roda escondido, sem janela. Para abrir, use o atalho da Área de Trabalho
  ou acesse http://localhost:3000. De outro computador da rede: http://IP-DESTE-PC:3000
- Na primeira vez, se o Windows perguntar sobre o Firewall, clique em "Permitir acesso".

ARQUIVOS
- dados\\guarda-volumes.db   banco de dados (faça cópia de segurança desta pasta "dados")
- dados\\servidor.log        registro de funcionamento e erros

ATIVAÇÃO
O sistema é ativado para ESTE computador. Se a pasta for copiada para outro
computador, ele pede uma nova ativação.
`;

const LEIA_ME_ATIVADOR = `ATIVADOR DO GUARDAFÁCIL  —  USO EXCLUSIVO DO PROPRIETÁRIO
==========================================================
Desenvolvido por Esdras Peres Neves de Andrade

NUNCA deixe esta pasta no computador do hospital.
Guarde uma cópia de segurança do arquivo chave-privada.pem (pen drive, nuvem pessoal):
sem ele não é possível gerar novas ativações.

COMO ATIVAR UM COMPUTADOR
1. No computador do hospital, abra o GuardaFácil. Aparece a tela
   "Ativar o sistema" com o CÓDIGO DO COMPUTADOR (ex.: ABCD-EFGH-JKLM-NPQR).
2. Aqui no seu computador, abra AtivadorGuardaFacil.exe, cole o código e aperte Enter.
3. A chave de ativação aparece e já fica copiada. Cole na tela de ativação.
   Na primeira ativação, defina também a senha do Painel do Proprietário.

Cada chave só funciona no computador daquele código.
O histórico das chaves geradas fica em chaves-geradas.txt.
`;

function escrever(arquivo, texto) {
  fs.writeFileSync(arquivo, '\ufeff' + texto.replace(/\n/g, '\r\n'));
}

function zipar(pasta) {
  const zip = pasta + '.zip';
  fs.rmSync(zip, { force: true });
  execFileSync('zip', ['-r', '-q', '-X', path.basename(zip), path.basename(pasta)], { cwd: path.dirname(pasta) });
  return zip;
}

(async () => {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(TMP, { recursive: true });
  const exeWin = nodeExeWindows();
  const assets = arquivosPublicos();

  const pastaHosp = path.join(DIST, 'GuardaFacil');
  const pastaAtiv = path.join(DIST, 'Ativador');

  await montar({ base: exeWin, destino: path.join(pastaHosp, 'GuardaFacil.exe'), entrada: 'programa.js', nome: 'programa',
    assets, descricao: 'GuardaFácil', gui: true, windows: true });
  await montar({ base: exeWin, destino: path.join(pastaAtiv, 'AtivadorGuardaFacil.exe'), entrada: 'ativador.js', nome: 'ativador',
    assets: {}, descricao: 'Ativador do GuardaFácil', gui: false, windows: true });
  escrever(path.join(pastaHosp, 'LEIA-ME.txt'), LEIA_ME_HOSPITAL);
  escrever(path.join(pastaAtiv, 'LEIA-ME.txt'), LEIA_ME_ATIVADOR);
  if (argChave) {
    fs.copyFileSync(argChave, path.join(pastaAtiv, 'chave-privada.pem'));
    passo('chave privada copiada para a pasta do Ativador');
  }

  if (linux) {
    await montar({ base: process.execPath, destino: path.join(DIST, 'linux', 'guardavolumes'), entrada: 'programa.js', nome: 'programa-linux',
      assets, windows: false });
    await montar({ base: process.execPath, destino: path.join(DIST, 'linux', 'ativador'), entrada: 'ativador.js', nome: 'ativador-linux',
      assets: {}, windows: false });
  }

  fs.rmSync(TMP, { recursive: true, force: true });
  const z1 = zipar(pastaHosp);
  const z2 = zipar(pastaAtiv);
  for (const f of [path.join(pastaHosp, 'GuardaFacil.exe'), path.join(pastaAtiv, 'AtivadorGuardaFacil.exe'), z1, z2]) {
    console.log(`  ${path.relative(DIST, f)}  ${(fs.statSync(f).size / 1048576).toFixed(1)} MB`);
  }
  console.log('Pronto.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
