// Monta a pasta de ENTREGA do AcompanhaHMP (versão para instalar no computador servidor).
// - Compila o site (Vite) para dist/
// - Junta e MINIFICA todo o servidor em um único arquivo (servidor.mjs) — código protegido
// - Copia só o necessário (nada de código-fonte, ferramentas do desenvolvedor ou chaves)
import { build as esbuild } from 'esbuild';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'entrega', 'AcompanhaHMP');

const rmrf = (p) => fs.rmSync(p, { recursive: true, force: true });
const copyDir = (src, dest) => {
  fs.mkdirSync(dest, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dest, e.name);
    if (e.isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d);
  }
};

console.log('1/4  Compilando o site (Vite)...');
execSync('npx vite build', { stdio: 'inherit' });

console.log('2/4  Protegendo o servidor (bundle + minificação)...');
rmrf(OUT);
fs.mkdirSync(OUT, { recursive: true });
await esbuild({
  entryPoints: [path.join(ROOT, 'server', 'index.js')],
  bundle: true,
  minify: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  legalComments: 'none',
  outfile: path.join(OUT, 'servidor.mjs'),
  // Pacotes de terceiros ficam no node_modules (instalados no local); só o NOSSO código é protegido.
  external: ['express', 'multer', 'dotenv', 'oracledb'],
  banner: { js: '// AcompanhaHMP - Sistema desenvolvido por Esdras Peres Neves de Andrade. Codigo protegido.' },
});

console.log('3/4  Copiando site, consultas SQL e atalhos...');
copyDir(path.join(ROOT, 'dist'), path.join(OUT, 'dist'));
copyDir(path.join(ROOT, 'server', 'sql'), path.join(OUT, 'sql'));
copyDir(path.join(ROOT, 'windows'), OUT);
fs.copyFileSync(path.join(ROOT, '.env.example'), path.join(OUT, '.env.example'));

// package.json só com as dependências de produção
fs.writeFileSync(path.join(OUT, 'package.json'), JSON.stringify({
  name: 'acompanhahmp', version: '1.0.0', private: true, type: 'module',
  scripts: { start: 'node servidor.mjs' },
  dependencies: { express: '^4.21.2', multer: '^1.4.5-lts.1', dotenv: '^16.4.7', oracledb: '^6.7.1' },
  engines: { node: '>=22.13' },
}, null, 2));

console.log('4/4  Escrevendo instalador e instruções...');
fs.writeFileSync(path.join(OUT, 'INSTALAR.bat'),
  ['@echo off', 'cd /d "%~dp0"', 'echo Instalando o AcompanhaHMP (uma unica vez)...',
   'if not exist .env copy .env.example .env >nul', 'call npm install --omit=dev --no-audit --no-fund',
   'echo.', 'echo Pronto! Abra o arquivo .env e preencha os dados do Oracle e seu WhatsApp.',
   'echo Depois use AcompanhaHMP.vbs para iniciar.', 'pause'].join('\r\n') + '\r\n');
fs.writeFileSync(path.join(OUT, 'LEIA-PRIMEIRO.txt'),
  ['AcompanhaHMP - Instalacao', '==========================', '',
   'Requisito: Node.js 22.13 ou mais novo (https://nodejs.org).', '',
   '1) Rode INSTALAR.bat (uma vez; precisa de internet so nesta etapa).',
   '2) Abra o arquivo .env e preencha Oracle e LICENSE_WHATSAPP.',
   '3) De dois cliques em AcompanhaHMP.vbs para iniciar (sem janela preta).',
   '4) No primeiro acesso aparece o ID do computador: envie ao desenvolvedor para receber a chave.',
   '5) Para iniciar junto com o Windows, rode "Iniciar com o Windows.vbs".',
   '', 'Parar: "Parar AcompanhaHMP.vbs".   Problemas: "DIAGNOSTICO (mostrar janela).bat".',
   'Backup: na tela Usuarios (admin) ou copie as pastas data e uploads.',
   '', 'Sistema desenvolvido por Esdras Peres Neves de Andrade.'].join('\r\n') + '\r\n');

console.log('\nOK! Pasta de entrega pronta em:', OUT);
