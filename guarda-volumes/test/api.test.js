'use strict';
process.env.DB_FILE = ':memory:';

const test = require('node:test');
const assert = require('node:assert');
const { server, tempoDeUso } = require('../server');

let base;
test.before(() => new Promise((r) => server.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => new Promise((r) => server.close(r)));

function cliente() {
  let cookie = '';
  return async (metodo, caminho, corpo) => {
    const r = await fetch(base + caminho, {
      method: metodo,
      headers: { ...(corpo ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    const sc = r.headers.get('set-cookie');
    if (sc) cookie = sc.split(';')[0];
    return { status: r.status, body: await r.json().catch(() => null) };
  };
}

test('tempoDeUso formata como "Xh Ymin"', () => {
  const ini = new Date('2026-01-01T10:00:00Z');
  assert.equal(tempoDeUso(ini.toISOString(), new Date('2026-01-01T13:25:40Z')), '3h 25min');
  assert.equal(tempoDeUso(ini.toISOString(), ini), '0h 0min');
});

test('fluxo completo: cadastro, ocupar, liberar, histórico e permissões', async () => {
  const admin = cliente();
  const comum = cliente();
  const anon = cliente();

  assert.equal((await anon('GET', '/api/lockers')).status, 401);

  const r1 = await admin('POST', '/api/auth/register', { full_name: 'Ana Admin', email: 'ANA@hmp.com', password: 'segredo1' });
  assert.equal(r1.status, 201);
  assert.equal(r1.body.role, 'admin');
  assert.equal(r1.body.email, 'ana@hmp.com');

  const r2 = await comum('POST', '/api/auth/register', { full_name: 'Bruno', email: 'bruno@hmp.com', password: 'segredo2' });
  assert.equal(r2.body.role, 'user');
  assert.equal((await comum('POST', '/api/auth/register', { full_name: 'X', email: 'bruno@hmp.com', password: 'segredo2' })).status, 409);

  const lockers = (await admin('GET', '/api/lockers')).body;
  assert.equal(lockers.length, 104);
  assert.ok(lockers.every((l) => l.status === 'livre'));

  assert.equal((await admin('POST', '/api/lockers/5/ocupar', { colaborador: 'Maria', setor: '' })).status, 400);
  const oc = await admin('POST', '/api/lockers/5/ocupar', { colaborador: ' Maria Silva ', setor: 'UTI', telefone: '(81) 99999-0000' });
  assert.equal(oc.status, 200);
  assert.equal(oc.body.status, 'ocupado');
  assert.equal(oc.body.colaborador_atual, 'Maria Silva');
  assert.equal((await comum('POST', '/api/lockers/5/ocupar', { colaborador: 'Outro', setor: 'UTI' })).status, 409);
  assert.equal((await admin('POST', '/api/lockers/999/ocupar', { colaborador: 'A', setor: 'B' })).status, 404);

  const sug = (await comum('GET', '/api/sugestoes')).body;
  assert.deepEqual(sug.colaboradores, ['Maria Silva']);
  assert.deepEqual(sug.setores, ['UTI']);

  const lib = await comum('POST', '/api/lockers/5/liberar');
  assert.equal(lib.status, 200);
  assert.equal(lib.body.status, 'livre');
  assert.equal(lib.body.colaborador_atual, null);
  assert.equal((await comum('POST', '/api/lockers/5/liberar')).status, 409);

  const usos = (await comum('GET', '/api/usages')).body;
  assert.equal(usos.length, 1);
  assert.equal(usos[0].numero_armario, 5);
  assert.equal(usos[0].colaborador, 'Maria Silva');
  assert.equal(usos[0].telefone, '(81) 99999-0000');
  assert.match(usos[0].tempo_uso, /^\d+h \d+min$/);
  assert.ok(usos[0].hora_saida);

  // somente admin gerencia usuários
  assert.equal((await comum('GET', '/api/users')).status, 403);
  assert.equal((await admin('GET', '/api/users')).body.length, 2);

  // login / logout
  const novo = cliente();
  assert.equal((await novo('POST', '/api/auth/login', { email: 'bruno@hmp.com', password: 'errada' })).status, 401);
  assert.equal((await novo('POST', '/api/auth/login', { email: 'bruno@hmp.com', password: 'segredo2' })).status, 200);
  assert.equal((await novo('GET', '/api/auth/me')).body.full_name, 'Bruno');
  await novo('POST', '/api/auth/logout');
  assert.equal((await novo('GET', '/api/auth/me')).status, 401);
});

test('serve a interface e bloqueia acesso fora da pasta public', async () => {
  const r = await fetch(base + '/Dashboard');
  assert.equal(r.status, 200);
  assert.match(await r.text(), /GuardaVolumes HMP/);
  assert.equal((await fetch(base + '/app.js')).status, 200);
  assert.equal((await fetch(base + '/nao-existe.js')).status, 404);
  assert.notEqual((await fetch(base + '/..%2fserver.js')).status, 200);
});
