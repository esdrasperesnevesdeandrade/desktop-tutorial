'use strict';
process.env.DB_FILE = ':memory:';

const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { server, tempoDeUso } = require('../server');
const licenca = require('../licenca');

// Par de chaves só para os testes (a chave privada real fica com o proprietário)
const par = crypto.generateKeyPairSync('ed25519');
const PRIV_TESTE = par.privateKey.export({ type: 'pkcs8', format: 'pem' });
licenca._usarChavePublicaDeTeste(par.publicKey.export({ type: 'spki', format: 'pem' }));

let base;
test.before(() => new Promise((r) => server.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => new Promise((r) => server.close(r)));

function cliente() {
  const jar = {};
  return async (metodo, caminho, corpo) => {
    const cookie = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
    const r = await fetch(base + caminho, {
      method: metodo,
      headers: { ...(corpo ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    for (const sc of r.headers.getSetCookie()) {
      const [kv] = sc.split(';');
      const i = kv.indexOf('=');
      jar[kv.slice(0, i)] = kv.slice(i + 1);
    }
    return { status: r.status, body: await r.json().catch(() => null) };
  };
}

test('tempoDeUso formata como "Xh Ymin"', () => {
  const ini = new Date('2026-01-01T10:00:00Z');
  assert.equal(tempoDeUso(ini.toISOString(), new Date('2026-01-01T13:25:40Z')), '3h 25min');
  assert.equal(tempoDeUso(ini.toISOString(), ini), '0h 0min');
});

const admin = cliente();
const bruno = cliente();
const dono = cliente();

test('ativação vinculada ao computador', async () => {
  const anon = cliente();
  const st = (await anon('GET', '/api/status')).body;
  assert.equal(st.ativado, false);
  assert.match(st.codigo_computador, /^[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
  assert.equal(st.codigo_computador, licenca.codigoDoComputador());
  assert.equal(st.precisa_senha_dono, true);

  // nada funciona antes de ativar
  assert.equal((await anon('POST', '/api/auth/register', { full_name: 'X', email: 'x@x.com', password: '123456' })).status, 423);
  assert.equal((await anon('GET', '/api/lockers')).status, 423);

  // chave de outro computador não serve
  const outra = licenca.gerarChave('AAAA-BBBB-CCCC-DDDD', PRIV_TESTE);
  assert.equal((await anon('POST', '/api/ativacao', { chave: outra, senha_dono: 'senha-do-dono' })).status, 400);
  // chave assinada com outra chave privada não serve
  const falsa = crypto.generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' });
  assert.equal((await anon('POST', '/api/ativacao', { chave: licenca.gerarChave(st.codigo_computador, falsa), senha_dono: 'senha-do-dono' })).status, 400);

  const certa = licenca.gerarChave(st.codigo_computador.toLowerCase(), PRIV_TESTE);
  // primeira ativação exige definir a senha do proprietário
  assert.equal((await anon('POST', '/api/ativacao', { chave: certa })).status, 400);
  // a chave aceita espaços/quebras de linha ao colar
  const comEspacos = certa.slice(0, 30) + '\n ' + certa.slice(30);
  const ok = await anon('POST', '/api/ativacao', { chave: comEspacos, senha_dono: 'senha-do-dono' });
  assert.equal(ok.status, 200);
  assert.equal((await anon('GET', '/api/status')).body.ativado, true);
  assert.equal((await anon('POST', '/api/ativacao', { chave: certa })).status, 409);
});

test('primeira conta vira admin aprovado; as demais ficam pendentes', async () => {
  assert.equal((await cliente()('GET', '/api/lockers')).status, 401);

  const r1 = await admin('POST', '/api/auth/register', { full_name: 'Ana Admin', email: 'ANA@hmp.com', password: 'segredo1' });
  assert.equal(r1.status, 201);
  assert.equal(r1.body.role, 'admin');
  assert.equal(r1.body.email, 'ana@hmp.com');

  const r2 = await bruno('POST', '/api/auth/register', { full_name: 'Bruno', email: 'bruno@hmp.com', password: 'segredo2' });
  assert.equal(r2.status, 202);
  assert.equal(r2.body.pendente, true);
  assert.equal((await bruno('GET', '/api/lockers')).status, 401, 'pendente não ganha sessão');
  const login = await bruno('POST', '/api/auth/login', { email: 'bruno@hmp.com', password: 'segredo2' });
  assert.equal(login.status, 403);
  assert.match(login.body.erro, /aguardando aprovação/);
  assert.equal((await bruno('POST', '/api/auth/register', { full_name: 'X', email: 'bruno@hmp.com', password: 'segredo2' })).status, 409);
});

test('painel do proprietário: senha, aprovação de cadastro', async () => {
  // a senha foi definida na ativação
  assert.equal((await dono('GET', '/api/dono/sessao')).body.configurado, true);
  assert.equal((await dono('GET', '/api/dono/resumo')).status, 401);
  assert.equal((await dono('POST', '/api/dono/login', { senha: 'errada' })).status, 401);
  assert.equal((await dono('POST', '/api/dono/login', { senha: 'senha-do-dono' })).status, 200);

  // sessão de usuário do hospital não abre o painel
  assert.equal((await admin('GET', '/api/dono/resumo')).status, 401);

  const resumo = (await dono('GET', '/api/dono/resumo')).body;
  assert.equal(resumo.pendentes, 1);
  const pend = resumo.usuarios.find((u) => u.email === 'bruno@hmp.com');
  assert.equal(pend.status, 'pendente');

  assert.equal((await dono('POST', `/api/dono/usuarios/${pend.id}/aprovar`)).status, 200);
  assert.equal((await bruno('POST', '/api/auth/login', { email: 'bruno@hmp.com', password: 'segredo2' })).status, 200);
  assert.equal((await bruno('GET', '/api/auth/me')).body.full_name, 'Bruno');

  // suspender derruba a sessão
  assert.equal((await dono('POST', `/api/dono/usuarios/${pend.id}/recusar`)).status, 200);
  assert.equal((await bruno('GET', '/api/lockers')).status, 401);
  assert.equal((await bruno('POST', '/api/auth/login', { email: 'bruno@hmp.com', password: 'segredo2' })).status, 403);
  await dono('POST', `/api/dono/usuarios/${pend.id}/aprovar`);
  await bruno('POST', '/api/auth/login', { email: 'bruno@hmp.com', password: 'segredo2' });
});

test('ocupar, liberar e histórico', async () => {
  const lockers = (await admin('GET', '/api/lockers')).body;
  assert.equal(lockers.length, 104);

  assert.equal((await admin('POST', '/api/lockers/5/ocupar', { colaborador: 'Maria', setor: '' })).status, 400);
  const oc = await admin('POST', '/api/lockers/5/ocupar', { colaborador: ' Maria Silva ', setor: 'UTI', telefone: '(81) 99999-0000' });
  assert.equal(oc.status, 200);
  assert.equal(oc.body.colaborador_atual, 'Maria Silva');
  assert.equal((await bruno('POST', '/api/lockers/5/ocupar', { colaborador: 'Outro', setor: 'UTI', telefone: '81988887777' })).status, 409);
  // telefone obrigatório e válido
  assert.equal((await admin('POST', '/api/lockers/6/ocupar', { colaborador: 'Sem Fone', setor: 'UTI' })).status, 400);
  assert.equal((await admin('POST', '/api/lockers/6/ocupar', { colaborador: 'Sem Fone', setor: 'UTI', telefone: '9999' })).status, 400);

  const lib = await bruno('POST', '/api/lockers/5/liberar');
  assert.equal(lib.status, 200);
  assert.equal(lib.body.status, 'livre');
  const usos = (await bruno('GET', '/api/usages')).body;
  assert.equal(usos.length, 1);
  assert.match(usos[0].tempo_uso, /^\d+h \d+min$/);
});

test('bloqueio manual pelo proprietário', async () => {
  const r = await dono('POST', '/api/dono/bloquear', { mensagem: 'Pagamento pendente.' });
  assert.equal(r.body.bloqueado, true);

  const st = (await cliente()('GET', '/api/status')).body;
  assert.equal(st.bloqueado, true);
  assert.equal(st.mensagem, 'Pagamento pendente.');

  const bloq = await admin('GET', '/api/lockers');
  assert.equal(bloq.status, 423);
  assert.equal((await admin('POST', '/api/lockers/1/ocupar', { colaborador: 'A', setor: 'B' })).status, 423);
  // o painel continua funcionando para desbloquear
  assert.equal((await dono('GET', '/api/dono/resumo')).status, 200);

  await dono('POST', '/api/dono/desbloquear');
  assert.equal((await admin('GET', '/api/lockers')).status, 200);
  // dados preservados
  assert.equal((await admin('GET', '/api/usages')).body.length, 1);
});

test('licença vencida bloqueia sozinha', async () => {
  const ontem = new Date(Date.now() - 86400000);
  const p = (n) => String(n).padStart(2, '0');
  const data = `${ontem.getFullYear()}-${p(ontem.getMonth() + 1)}-${p(ontem.getDate())}`;
  assert.equal((await dono('POST', '/api/dono/configuracoes', { licenca_ate: 'xx' })).status, 400);
  const r = await dono('POST', '/api/dono/configuracoes', { licenca_ate: data, contato: '(81) 90000-0000' });
  assert.equal(r.body.bloqueado, true);
  assert.equal(r.body.motivo, 'licenca_vencida');
  assert.equal((await admin('GET', '/api/lockers')).status, 423);

  const hoje = new Date();
  const dataHoje = `${hoje.getFullYear()}-${p(hoje.getMonth() + 1)}-${p(hoje.getDate())}`;
  const r2 = await dono('POST', '/api/dono/configuracoes', { licenca_ate: dataHoje });
  assert.equal(r2.body.bloqueado, false, 'vale até o fim do dia');
  assert.equal(r2.body.dias_restantes, 0);
  assert.equal((await admin('GET', '/api/lockers')).status, 200);
  await dono('POST', '/api/dono/configuracoes', { licenca_ate: '' });
});

test('limite de tentativas de senha do proprietário', async () => {
  const atacante = cliente();
  let ultimo;
  for (let i = 0; i < 9; i++) ultimo = await atacante('POST', '/api/dono/login', { senha: 'chute' + i });
  assert.equal(ultimo.status, 429);
});

test('serve a interface e o painel, e bloqueia acesso fora da pasta public', async () => {
  const r = await fetch(base + '/Dashboard');
  assert.equal(r.status, 200);
  assert.match(await r.text(), /GuardaVolumes HMP/);
  assert.match(await (await fetch(base + '/proprietario')).text(), /Painel do Proprietário/);
  assert.equal((await fetch(base + '/nao-existe.js')).status, 404);
  assert.notEqual((await fetch(base + '/..%2fserver.js')).status, 200);
});
