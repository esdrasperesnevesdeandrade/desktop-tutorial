// Comandos do proprietário, rodados no computador onde o sistema está instalado.
//   npm run dono -- senha <nova-senha>     define a senha do Painel do Proprietário
//   npm run dono -- status                 mostra se está bloqueado e a validade da licença
//   npm run dono -- licenca <AAAA-MM-DD>   define até quando a licença está paga ("nenhuma" remove)
//   npm run dono -- bloquear [mensagem]    bloqueia o sistema
//   npm run dono -- desbloquear            desbloqueia o sistema
'use strict';

const crypto = require('node:crypto');
const db = require('./db');

const [cmd, ...resto] = process.argv.slice(2);
const arg = resto.join(' ').trim();

function mostrarStatus() {
  const s = db.situacao();
  console.log(`Situação:  ${s.bloqueado ? 'BLOQUEADO' + (s.motivo === 'licenca_vencida' ? ' (licença vencida)' : ' (bloqueio manual)') : 'liberado'}`);
  console.log(`Licença:   ${s.licenca_ate ? `paga até ${s.licenca_ate.split('-').reverse().join('/')} (${s.dias_restantes} dia(s))` : 'sem data de vencimento'}`);
  console.log(`Senha do painel: ${db.getConfig('dono_senha_hash') ? 'definida' : 'NÃO definida'}`);
  const p = db.prepare("SELECT COUNT(*) AS n FROM usuarios WHERE status = 'pendente'").get().n;
  console.log(`Cadastros aguardando aprovação: ${p}`);
}

switch (cmd) {
  case 'senha': {
    if (arg.length < 8) {
      console.error('Use uma senha com pelo menos 8 caracteres.');
      process.exit(1);
    }
    const salt = crypto.randomBytes(16).toString('hex');
    db.setConfig('dono_senha_hash', `${salt}:${crypto.scryptSync(arg, salt, 64).toString('hex')}`);
    db.prepare('DELETE FROM sessoes_dono').run();
    console.log('Senha do Painel do Proprietário definida.');
    break;
  }
  case 'licenca': {
    if (!arg || arg === 'nenhuma') db.setConfig('licenca_ate', null);
    else if (/^\d{4}-\d{2}-\d{2}$/.test(arg)) db.setConfig('licenca_ate', arg);
    else {
      console.error('Informe a data no formato AAAA-MM-DD, por exemplo 2026-12-31.');
      process.exit(1);
    }
    mostrarStatus();
    break;
  }
  case 'bloquear':
    db.setConfig('bloqueado', '1');
    if (arg) db.setConfig('mensagem_bloqueio', arg);
    mostrarStatus();
    break;
  case 'desbloquear':
    db.setConfig('bloqueado', null);
    mostrarStatus();
    break;
  case 'status':
    mostrarStatus();
    break;
  default:
    console.log(`Uso:
  npm run dono -- senha <nova-senha>
  npm run dono -- status
  npm run dono -- licenca <AAAA-MM-DD | nenhuma>
  npm run dono -- bloquear [mensagem]
  npm run dono -- desbloquear`);
}
