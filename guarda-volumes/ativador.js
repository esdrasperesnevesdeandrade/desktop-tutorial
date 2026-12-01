// Ativador do GuardaFácil — fica SÓ com o proprietário, nunca no computador do hospital.
//
// Gera a chave de ativação para o código mostrado na tela "Ativar o sistema".
// Precisa do arquivo chave-privada.pem na mesma pasta.
//
//   AtivadorGuardaFacil.exe                 pergunta o código e mostra a chave
//   AtivadorGuardaFacil.exe ABCD-EFGH-...   gera direto para esse código
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { spawnSync } = require('node:child_process');
const { ehPrograma } = require('./caminhos');
const licenca = require('./licenca');

const PASTA = ehPrograma ? path.dirname(process.execPath) : process.cwd();
const ARQ_CHAVE = process.env.GV_CHAVE_PRIVADA || path.join(PASTA, 'chave-privada.pem');
const ARQ_HISTORICO = path.join(PASTA, 'chaves-geradas.txt');

function sair(msg, codigo = 1) {
  console.log('\n' + msg + '\n');
  if (ehPrograma && process.stdin.isTTY) {
    console.log('Aperte Enter para fechar.');
    try { fs.readSync(0, Buffer.alloc(16)); } catch {}
  }
  process.exit(codigo);
}

function copiar(texto) {
  if (process.platform !== 'win32') return false;
  const r = spawnSync('clip.exe', { input: Buffer.from('\ufeff' + texto, 'utf16le'), windowsHide: true });
  return r.status === 0;
}

let privada;
try {
  privada = fs.readFileSync(ARQ_CHAVE, 'utf8');
  // Confere se a chave privada combina com a chave pública embutida no sistema
  const teste = licenca.gerarChave('TEST-TEST-TEST-TEST', privada);
  if (!licenca.chaveValida(teste, 'TEST-TEST-TEST-TEST'))
    sair('ATENÇÃO: este chave-privada.pem NÃO corresponde à versão do sistema deste Ativador.\nAs chaves geradas não funcionariam.');
} catch (e) {
  if (e.code === 'ENOENT') sair(`Não encontrei o arquivo chave-privada.pem.\nColoque-o na mesma pasta do Ativador:\n${PASTA}`);
  else sair('Não consegui ler a chave privada: ' + e.message);
}

function gerar(codigoBruto) {
  const codigo = licenca.normalizarCodigo(codigoBruto);
  if (!/^[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/.test(codigo)) {
    console.log('\n  Código inválido. Ele tem 16 letras/números no formato XXXX-XXXX-XXXX-XXXX.\n');
    return false;
  }
  const chave = licenca.gerarChave(codigo, privada);
  console.log('\n  Código do computador: ' + codigo);
  console.log('  Chave de ativação:\n');
  console.log('  ' + chave + '\n');
  if (copiar(chave)) console.log('  (A chave já foi copiada. É só colar na tela de ativação.)\n');
  try {
    fs.appendFileSync(ARQ_HISTORICO, `${new Date().toLocaleString('pt-BR')}\t${codigo}\t${chave}\n`);
  } catch {}
  return true;
}

console.log('==========================================================');
console.log('   Ativador do GuardaFácil');
console.log('   Mantenha este programa e a chave privada só com você.');
console.log('   Desenvolvido por Esdras Peres Neves de Andrade');
console.log('==========================================================');

const argCodigo = process.argv.slice(2).find((a) => !a.startsWith('-'));
if (argCodigo) {
  process.exit(gerar(argCodigo) ? 0 : 1);
} else {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const perguntar = () =>
    rl.question('\nCole o código do computador (ou deixe vazio para sair): ', (r) => {
      if (!r.trim()) return rl.close();
      gerar(r);
      perguntar();
    });
  perguntar();
}
