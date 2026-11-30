// Ferramenta de linha de comando para gerenciar usuários.
//   node usuario.js listar
//   node usuario.js senha  <email> <nova-senha>
//   node usuario.js admin  <email>
//   node usuario.js comum  <email>
//   node usuario.js aprovar <email>
'use strict';

const crypto = require('node:crypto');
const db = require('./db');

const [cmd, email, valor] = process.argv.slice(2);

function achar(e) {
  const u = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(String(e || '').toLowerCase());
  if (!u) {
    console.error(`Usuário não encontrado: ${e}`);
    process.exit(1);
  }
  return u;
}

switch (cmd) {
  case 'listar': {
    const lista = db.prepare('SELECT full_name, email, role, status FROM usuarios ORDER BY full_name').all();
    if (!lista.length) console.log('Nenhum usuário cadastrado. A primeira conta criada vira administradora.');
    for (const u of lista) console.log(`${u.role === 'admin' ? '[admin]' : '[comum]'} [${u.status}]  ${u.full_name} <${u.email}>`);
    break;
  }
  case 'senha': {
    const u = achar(email);
    if (!valor || valor.length < 6) {
      console.error('Informe a nova senha (mínimo 6 caracteres).');
      process.exit(1);
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(valor, salt, 64).toString('hex');
    db.prepare('UPDATE usuarios SET senha_hash = ? WHERE id = ?').run(`${salt}:${hash}`, u.id);
    db.prepare('DELETE FROM sessoes WHERE usuario_id = ?').run(u.id);
    console.log(`Senha de ${u.email} alterada.`);
    break;
  }
  case 'admin':
  case 'comum': {
    const u = achar(email);
    db.prepare('UPDATE usuarios SET role = ? WHERE id = ?').run(cmd === 'admin' ? 'admin' : 'user', u.id);
    console.log(`${u.email} agora é ${cmd === 'admin' ? 'administrador' : 'usuário comum'}.`);
    break;
  }
  case 'aprovar': {
    const u = achar(email);
    db.prepare("UPDATE usuarios SET status = 'aprovado', revisado_em = ? WHERE id = ?").run(new Date().toISOString(), u.id);
    console.log(`${u.email} aprovado.`);
    break;
  }
  default:
    console.log(`Uso:
  npm run usuario -- listar
  npm run usuario -- senha <email> <nova-senha>
  npm run usuario -- admin <email>
  npm run usuario -- comum <email>
  npm run usuario -- aprovar <email>`);
}
