/* Painel do Proprietário — aprovar cadastros, bloquear o sistema e controlar a licença */
'use strict';

const $app = document.getElementById('app');
const ic = window.icon;
let dados = null;
let timer = null;

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
const pad = (n) => String(n).padStart(2, '0');
function fmt(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const dataBr = (s) => (s ? s.split('-').reverse().join('/') : '');

async function api(caminho, metodo = 'GET', corpo) {
  const r = await fetch(caminho, {
    method: metodo,
    headers: corpo ? { 'Content-Type': 'application/json' } : {},
    body: corpo ? JSON.stringify(corpo) : undefined,
    credentials: 'same-origin',
  });
  let d = null;
  try { d = await r.json(); } catch { /* vazio */ }
  if (!r.ok) {
    const e = new Error((d && d.erro) || `Erro ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return d;
}

function toast(msg, tipo = 'success') {
  let wrap = document.querySelector('.toast-wrap');
  if (!wrap) { wrap = document.createElement('div'); wrap.className = 'toast-wrap'; document.body.appendChild(wrap); }
  const el = document.createElement('div');
  el.className = `alert alert-${tipo}`;
  el.innerHTML = `${ic(tipo === 'success' ? 'check' : 'alert', 'ic-sm')}<div>${esc(msg)}</div>`;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

async function iniciar() {
  clearInterval(timer);
  let s;
  try {
    s = await api('/api/dono/sessao');
  } catch (e) {
    return telaMensagem('Acesso não permitido', e.message);
  }
  if (!s.configurado) {
    return telaMensagem('Sistema ainda não ativado',
      'A senha do Painel do Proprietário é criada junto com a ativação. Abra o sistema neste endereço, sem o /proprietario, e faça a ativação.');
  }
  if (!s.logado) return telaLogin();
  await carregar();
  timer = setInterval(() => carregar(true), 30000);
}

function telaMensagem(titulo, texto, codigo) {
  $app.innerHTML = `<div class="auth"><div class="auth-card">
    <div class="cadeado" style="background:var(--blue-100);color:var(--blue-700)">${ic('shieldUser', 'ic-xl')}</div>
    <h1 style="font-size:1.5rem">${esc(titulo)}</h1><p class="sub">${esc(texto)}</p>
    ${codigo ? `<code style="display:block;background:#f1f5f9;padding:.75rem;border-radius:.5rem;font-size:.875rem">${esc(codigo)}</code>` : ''}
    <button class="btn btn-outline" style="margin-top:1.5rem" onclick="location.reload()">Tentar novamente</button>
  </div></div>`;
}

function telaLogin() {
  $app.innerHTML = `<div class="auth"><div class="auth-card" style="border-top-color:var(--slate-900)">
    <div class="cadeado" style="background:#e2e8f0;color:var(--slate-900)">${ic('shieldUser', 'ic-xl')}</div>
    <h1 style="font-size:1.625rem">Painel do Proprietário</h1>
    <p class="sub">GuardaFácil — acesso restrito</p>
    <div id="msg"></div>
    <form id="f" novalidate>
      <div><label for="senha">Senha do proprietário</label><div class="field">${ic('lock')}<input class="input" id="senha" type="password" autocomplete="current-password" required autofocus></div></div>
      <button class="btn btn-dark" type="submit">Entrar</button>
    </form>
  </div><p class="credito"><strong>GuardaFácil</strong> · Desenvolvido por Esdras Peres Neves de Andrade</p></div>`;
  document.getElementById('f').onsubmit = async (e) => {
    e.preventDefault();
    const b = e.target.querySelector('button');
    b.disabled = true;
    try {
      await api('/api/dono/login', 'POST', { senha: document.getElementById('senha').value });
      iniciar();
    } catch (err) {
      document.getElementById('msg').innerHTML = `<div class="alert alert-error" style="margin-bottom:1rem;text-align:left">${ic('alert', 'ic-sm')}<div>${esc(err.message)}</div></div>`;
      b.disabled = false;
    }
  };
}

async function carregar(silencioso) {
  try {
    dados = await api('/api/dono/resumo');
  } catch (e) {
    if (e.status === 401) return telaLogin();
    if (!silencioso) toast(e.message, 'error');
    return;
  }
  // Não redesenha enquanto o proprietário está digitando num campo
  if (silencioso && document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
  desenhar();
}

function pill(status) {
  const m = { pendente: ['pill-pend', 'Pendente'], aprovado: ['pill-ok', 'Aprovado'], recusado: ['pill-rec', 'Recusado'] };
  const [c, t] = m[status] || ['pill-rec', status];
  return `<span class="status-pill ${c}">${t}</span>`;
}

function desenhar() {
  const s = dados.situacao;
  const pendentes = dados.usuarios.filter((u) => u.status === 'pendente');
  const licTxt = s.licenca_ate
    ? `Paga até <strong>${dataBr(s.licenca_ate)}</strong> — ${s.dias_restantes < 0 ? `<span style="color:var(--red-600)">vencida há ${-s.dias_restantes} dia(s)</span>` : s.dias_restantes === 0 ? 'vence hoje' : `${s.dias_restantes} dia(s) restantes`}`
    : 'Sem data de vencimento';

  $app.innerHTML = `
  <header class="dono-top"><div class="container">
    <div><h1>${ic('shieldUser')} Painel do Proprietário</h1><p>GuardaFácil · ${esc(location.host)}</p></div>
    <div style="display:flex;gap:.5rem"><button class="btn btn-sm" id="trocar-senha">${ic('lock', 'ic-sm')}Trocar minha senha</button>
    <button class="btn btn-sm" id="sair">${ic('logout', 'ic-sm')}Sair</button></div>
  </div></header>
  <div class="page"><div class="container">

    <div class="grid2">
      <div class="card">
        <div class="card-head" style="display:flex;justify-content:space-between;align-items:center">
          <h3 class="card-title">Situação do sistema</h3>
          <span class="status-pill ${s.bloqueado ? 'pill-bloq' : 'pill-ok'}">${s.bloqueado ? (s.motivo === 'licenca_vencida' ? 'Bloqueado (licença vencida)' : 'Bloqueado') : 'Liberado'}</span>
        </div>
        <div class="card-body">
          <p class="muted" style="font-size:.875rem;margin-bottom:1rem">${s.bloqueado
            ? 'Os usuários do hospital estão vendo a tela "Sistema bloqueado". Nenhum dado foi apagado.'
            : 'O hospital está usando o sistema normalmente.'}</p>
          <div class="campo"><label for="msg-bloq">Mensagem exibida quando bloqueado</label>
            <textarea class="input" id="msg-bloq" maxlength="500" placeholder="O acesso ao sistema está suspenso. Entre em contato com o responsável pelo sistema para regularizar.">${esc(dados.mensagem_personalizada)}</textarea></div>
          <div class="big-actions">
            ${s.motivo === 'manual'
              ? `<button class="btn btn-green" id="desbloquear">${ic('unlock', 'ic-sm')}Desbloquear sistema</button>`
              : `<button class="btn btn-red" id="bloquear">${ic('lock', 'ic-sm')}Bloquear sistema agora</button>`}
            <button class="btn btn-outline" id="salvar-msg">Salvar mensagem</button>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><h3 class="card-title">Licença / pagamento</h3></div>
        <div class="card-body">
          <p style="font-size:.875rem;margin-bottom:1rem">${licTxt}</p>
          <div class="form-row campo">
            <div><label for="lic">Pago até</label><input class="input" type="date" id="lic" value="${esc(s.licenca_ate || '')}"></div>
            <button class="btn btn-primary" id="salvar-lic">Salvar</button>
            <button class="btn btn-outline" id="mais30">+30 dias</button>
          </div>
          <p class="muted" style="font-size:.8125rem;margin-bottom:1rem">Depois dessa data o sistema bloqueia sozinho, mesmo que você não consiga acessar a VPN. O administrador do hospital vê um aviso 7 dias antes. Deixe vazio para não vencer.</p>
          <div class="campo"><label for="contato">Contato exibido no aviso e no bloqueio</label>
            <div class="form-row"><div><input class="input" id="contato" maxlength="200" placeholder="Ex.: (81) 99999-9999 / seu@email.com" value="${esc(s.contato || '')}"></div>
            <button class="btn btn-outline" id="salvar-contato">Salvar</button></div></div>
          <p style="font-size:.8125rem;margin-bottom:1rem">${dados.ativacao && dados.ativacao.ativado
            ? `<span class="status-pill pill-ok">Ativado neste computador</span> <span class="muted">código ${esc(dados.ativacao.codigo)}${dados.ativacao.ativado_em ? ' · desde ' + fmt(dados.ativacao.ativado_em) : ''}</span>`
            : `<span class="status-pill pill-bloq">Não ativado</span> <span class="muted">código ${esc(dados.ativacao ? dados.ativacao.codigo : '')}</span>`}</p>
          <div class="mini">
            <div><b>${dados.armarios_ocupados}</b><span>armários ocupados</span></div>
            <div><b>${dados.total_usos}</b><span>usos registrados</span></div>
            <div><b>${dados.usuarios.filter((u) => u.status === 'aprovado').length}</b><span>usuários ativos</span></div>
          </div>
        </div>
      </div>
    </div>

    <div class="card mb-6">
      <div class="card-head"><h3 class="card-title">Solicitações de cadastro ${pendentes.length ? `<span class="status-pill pill-pend" style="margin-left:.5rem">${pendentes.length}</span>` : ''}</h3></div>
      <div class="card-body">
        ${pendentes.length ? pendentes.map((u) => `
          <div class="pend">
            <div class="pend-info"><p>${esc(u.full_name)}</p><p>${esc(u.email)} · pedido em ${fmt(u.criado_em)}</p></div>
            <div class="acoes">
              <button class="btn btn-green btn-sm" data-acao="aprovar" data-id="${u.id}">Aprovar</button>
              <button class="btn btn-outline btn-sm" data-acao="recusar" data-id="${u.id}">Recusar</button>
            </div>
          </div>`).join('') : '<p class="muted" style="font-size:.875rem">Nenhuma solicitação aguardando. A página atualiza sozinha a cada 30 segundos.</p>'}
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h3 class="card-title">Todos os usuários (${dados.usuarios.length})</h3></div>
      <div class="card-body"><div class="table-wrap">
        <table><thead><tr><th>Nome</th><th>E-mail</th><th>Situação</th><th>Função</th><th>Cadastro</th><th></th></tr></thead>
        <tbody>${dados.usuarios.map((u) => `<tr>
          <td>${esc(u.full_name)}</td><td>${esc(u.email)}</td><td>${pill(u.status)}</td>
          <td><select class="input" data-funcao="${u.id}"><option value="user" ${u.role !== 'admin' ? 'selected' : ''}>Comum</option><option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Administrador</option></select></td>
          <td class="cell-date">${fmt(u.criado_em)}</td>
          <td><div class="acoes">
            ${u.status !== 'aprovado' ? `<button class="btn btn-outline btn-sm" data-acao="aprovar" data-id="${u.id}">Aprovar</button>` : `<button class="btn btn-outline btn-sm" data-acao="recusar" data-id="${u.id}" title="Impede o acesso desta pessoa">Suspender</button>`}
            <button class="btn btn-outline btn-sm" data-acao="senha" data-id="${u.id}" title="Definir uma nova senha para esta pessoa">Senha</button>
            <button class="btn btn-outline btn-sm" style="color:var(--red-600)" data-acao="excluir" data-id="${u.id}">Excluir</button>
          </div></td></tr>`).join('')}</tbody></table>
      </div></div>
    </div>
    <p class="muted" style="font-size:.75rem;margin-top:1rem;text-align:center">Horário do servidor: ${fmt(dados.horario_servidor)}</p>
    <p class="credito"><strong>GuardaFácil</strong> · Desenvolvido por Esdras Peres Neves de Andrade</p>
  </div></div>`;

  ligar();
}

function ligar() {
  const $ = (id) => document.getElementById(id);
  $('sair').onclick = async () => { await api('/api/dono/logout', 'POST').catch(() => {}); iniciar(); };
  $('trocar-senha').onclick = () => {
    const atual = prompt('Senha atual do proprietário:');
    if (atual === null) return;
    const nova = prompt('Nova senha (mínimo de 8 caracteres):');
    if (nova === null) return;
    if (prompt('Repita a nova senha:') !== nova) return toast('As senhas não conferem.', 'error');
    acao(() => api('/api/dono/senha', 'POST', { atual, nova }), 'Senha do proprietário alterada.');
  };

  const acao = async (fn, ok) => {
    try { await fn(); if (ok) toast(ok); await carregar(); } catch (e) { toast(e.message, 'error'); }
  };

  if ($('bloquear')) $('bloquear').onclick = () => {
    if (!confirm('Bloquear o sistema agora? Todos os usuários do hospital deixam de conseguir usar até você desbloquear. Nenhum dado é apagado.')) return;
    acao(() => api('/api/dono/bloquear', 'POST', { mensagem: $('msg-bloq').value }), 'Sistema bloqueado.');
  };
  if ($('desbloquear')) $('desbloquear').onclick = () =>
    acao(() => api('/api/dono/desbloquear', 'POST'), 'Sistema desbloqueado.');
  $('salvar-msg').onclick = () => acao(() => api('/api/dono/configuracoes', 'POST', { mensagem: $('msg-bloq').value }), 'Mensagem salva.');
  $('salvar-lic').onclick = () => acao(() => api('/api/dono/configuracoes', 'POST', { licenca_ate: $('lic').value }), $('lic').value ? `Licença válida até ${dataBr($('lic').value)}.` : 'Data de vencimento removida.');
  $('mais30').onclick = () => {
    const atual = dados.situacao.licenca_ate;
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    let base = atual ? new Date(atual + 'T00:00:00') : hoje;
    if (base < hoje) base = hoje;
    base.setDate(base.getDate() + 30);
    $('lic').value = `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`;
    $('salvar-lic').click();
  };
  $('salvar-contato').onclick = () => acao(() => api('/api/dono/configuracoes', 'POST', { contato: $('contato').value }), 'Contato salvo.');

  document.querySelectorAll('[data-acao]').forEach((b) => {
    b.onclick = () => {
      const id = b.dataset.id;
      const u = dados.usuarios.find((x) => String(x.id) === id);
      if (b.dataset.acao === 'aprovar') acao(() => api(`/api/dono/usuarios/${id}/aprovar`, 'POST'), `${u.full_name} aprovado(a).`);
      if (b.dataset.acao === 'recusar') {
        if (u.status === 'aprovado' && !confirm(`Suspender o acesso de ${u.full_name}?`)) return;
        acao(() => api(`/api/dono/usuarios/${id}/recusar`, 'POST'), u.status === 'aprovado' ? `${u.full_name} suspenso(a).` : `Cadastro de ${u.full_name} recusado.`);
      }
      if (b.dataset.acao === 'senha') {
        const nova = prompt(`Nova senha para ${u.full_name} (mínimo de 6 caracteres):`);
        if (nova === null) return;
        acao(() => api(`/api/dono/usuarios/${id}/senha`, 'POST', { senha: nova }), `Senha de ${u.full_name} redefinida. Informe a nova senha a essa pessoa.`);
      }
      if (b.dataset.acao === 'excluir') {
        if (!confirm(`Excluir a conta de ${u.full_name}? O histórico de uso dos armários não é afetado.`)) return;
        acao(() => api(`/api/dono/usuarios/${id}`, 'DELETE'), 'Conta excluída.');
      }
    };
  });
  document.querySelectorAll('[data-funcao]').forEach((sel) => {
    sel.onchange = () => acao(() => api(`/api/dono/usuarios/${sel.dataset.funcao}/funcao`, 'POST', { role: sel.value }), 'Função atualizada.');
  });
}

iniciar();
