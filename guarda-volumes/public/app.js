/* GuardaFácil — interface (JavaScript puro, sem dependências) */
'use strict';

const TOTAL = 104;
const $app = document.getElementById('app');
const $modal = document.getElementById('modal-root');
const ic = window.icon;

const estado = {
  usuario: null,
  busca: '',
  buscaHistorico: '',
  filtros: { inicio: '', fim: '', colaborador: 'todos', setor: 'todos' },
};

// ---------- utilidades ----------

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

async function api(caminho, opcoes = {}) {
  const r = await fetch(caminho, {
    method: opcoes.method || 'GET',
    headers: opcoes.body ? { 'Content-Type': 'application/json' } : {},
    body: opcoes.body ? JSON.stringify(opcoes.body) : undefined,
    credentials: 'same-origin',
  });
  let dados = null;
  try { dados = await r.json(); } catch { /* sem corpo */ }
  if (r.status === 423 && !caminho.startsWith('/api/status')) setTimeout(render, 0); // sistema foi bloqueado
  if (!r.ok) {
    const e = new Error((dados && dados.erro) || `Erro ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return dados;
}

const pad = (n) => String(n).padStart(2, '0');
function fmtData(iso) { if (!iso) return '—'; const d = new Date(iso); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; }
function fmtHora(iso) { if (!iso) return ''; const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
function fmtDataHora(iso) { return iso ? `${fmtData(iso)} ${fmtHora(iso)}` : '—'; }

function tempoDesde(iso) {
  const ms = Math.max(0, Date.now() - new Date(iso));
  return `${Math.floor(ms / 3600000)}h ${Math.floor((ms % 3600000) / 60000)}min`;
}
function minutosDe(tempo) {
  if (!tempo) return 0;
  const [h, m] = String(tempo).split(' ');
  return (parseInt(h) || 0) * 60 + (parseInt(m) || 0);
}
function fmtMinutos(min) { return `${Math.floor(min / 60)}h ${Math.round(min % 60)}min`; }

function toast(msg, tipo = 'success') {
  let wrap = document.querySelector('.toast-wrap');
  if (!wrap) { wrap = document.createElement('div'); wrap.className = 'toast-wrap'; document.body.appendChild(wrap); }
  const el = document.createElement('div');
  el.className = `alert alert-${tipo}`;
  el.setAttribute('role', 'status');
  el.innerHTML = `${ic(tipo === 'success' ? 'check' : 'alert', 'ic-sm')}<div>${esc(msg)}</div>`;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

// ---------- roteamento ----------

const PAGINAS = {
  '/': { titulo: 'Armários', render: paginaArmarios },
  '/Armarios': { titulo: 'Armários', render: paginaArmarios },
  '/Historico': { titulo: 'Histórico', render: paginaHistorico },
  '/Relatorios': { titulo: 'Relatórios', render: paginaRelatorios },
  '/Dashboard': { titulo: 'Dashboard', render: paginaDashboard },
};
const MENU = [
  { titulo: 'Armários', url: '/', icone: 'grid' },
  { titulo: 'Histórico', url: '/Historico', icone: 'history' },
  { titulo: 'Relatórios', url: '/Relatorios', icone: 'file' },
  { titulo: 'Dashboard', url: '/Dashboard', icone: 'chart' },
];

function ir(url) {
  if (location.pathname + location.search !== url) history.pushState({}, '', url);
  render();
}
window.addEventListener('popstate', render);
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-link]');
  if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); ir(a.getAttribute('href')); }
});

async function render() {
  fecharModal();
  const caminho = location.pathname;
  const telasAuth = { '/login': telaLogin, '/register': telaCadastro, '/forgot-password': telaEsqueci };

  try { estado.situacao = await api('/api/status'); } catch { estado.situacao = null; }
  if (estado.situacao && estado.situacao.ativado === false) {
    document.title = 'Ativar sistema · GuardaFácil';
    return telaAtivacao(estado.situacao);
  }
  if (estado.situacao && estado.situacao.bloqueado) {
    document.title = 'Sistema bloqueado · GuardaFácil';
    return telaBloqueado(estado.situacao);
  }
  if (estado.usuario === null) {
    try { estado.usuario = await api('/api/auth/me'); } catch { estado.usuario = false; }
  }
  if (telasAuth[caminho]) {
    if (estado.usuario) return ir('/');
    document.title = 'Entrar · GuardaFácil';
    return telasAuth[caminho]();
  }
  if (!estado.usuario) {
    return ir('/login' + (caminho !== '/' ? `?from=${encodeURIComponent(caminho)}` : ''));
  }
  const pagina = PAGINAS[caminho] || null;
  document.title = `${pagina ? pagina.titulo : 'Página não encontrada'} · GuardaFácil`;
  layout(caminho);
  const $conteudo = document.getElementById('conteudo');
  if (!pagina) {
    $conteudo.innerHTML = `<div class="page"><div class="container"><div class="page-head"><h1>Página não encontrada</h1><p>Esta página não existe.</p></div><a class="btn btn-primary" href="/" data-link>Voltar para Armários</a></div></div>`;
    return;
  }
  try {
    await pagina.render($conteudo);
  } catch (e) {
    if (e.status === 401) { estado.usuario = false; return ir('/login'); }
    if (e.status === 423) return; // a tela de bloqueio já foi agendada em api()
    $conteudo.innerHTML = `<div class="page"><div class="container"><div class="alert alert-error">${ic('alert', 'ic-sm')}<div>Erro ao carregar: ${esc(e.message)}</div></div></div></div>`;
  }
}

function layout(caminho) {
  const u = estado.usuario;
  const ativo = caminho === '/Armarios' ? '/' : caminho;
  $app.innerHTML = `
  <div class="shell">
    <aside class="sidebar" aria-label="Menu principal">
      <div class="sidebar-head">
        <div class="brand-logo">${ic('key', 'ic-lg')}</div>
        <div class="brand"><h2>GuardaFácil</h2><p>HOSPITAL MEMORIAL DE PERNAMBUCO</p></div>
      </div>
      <nav class="sidebar-nav">
        <div class="nav-label">Menu</div>
        ${MENU.map((m) => `<a href="${m.url}" data-link class="nav-item ${ativo === m.url ? 'active' : ''}">${ic(m.icone)}<span>${m.titulo}</span></a>`).join('')}
      </nav>
      <div class="sidebar-foot">
        <div class="me">
          <div class="avatar">${esc((u.full_name || 'U').charAt(0).toUpperCase())}</div>
          <div class="me-info"><p class="me-name">${esc(u.full_name || 'Usuário')}</p><p class="me-email">${esc(u.email || '')}</p></div>
        </div>
        <button class="btn btn-outline btn-logout" id="sair">${ic('logout', 'ic-sm')}Sair da Conta</button>
        <p class="credito-lateral">GuardaFácil · ${CREDITO}</p>
      </div>
    </aside>
    <div class="overlay" id="overlay"></div>
    <main class="main">
      <header class="topbar"><button id="abrir-menu" aria-label="Abrir menu">${ic('menu')}</button><h1>GuardaFácil</h1></header>
      ${avisoLicenca()}
      <div id="conteudo" style="flex:1"></div>
    </main>
  </div>`;
  const shell = $app.querySelector('.shell');
  document.getElementById('abrir-menu').onclick = () => shell.classList.add('nav-open');
  document.getElementById('overlay').onclick = () => shell.classList.remove('nav-open');
  document.getElementById('sair').onclick = async () => {
    if (!confirm('Tem certeza que deseja sair?')) return;
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    estado.usuario = false;
    ir('/login');
  };
}

function avisoLicenca() {
  const s = estado.situacao;
  if (!s || s.dias_restantes === null || s.dias_restantes > 7 || estado.usuario.role !== 'admin') return '';
  const quando = s.dias_restantes === 0 ? 'hoje' : s.dias_restantes === 1 ? 'amanhã' : `em ${s.dias_restantes} dias`;
  return `<div class="aviso-licenca" role="alert">${ic('alert', 'ic-sm')}<span>A licença do sistema vence <strong>${quando}</strong> (${s.licenca_ate.split('-').reverse().join('/')}). Regularize para evitar o bloqueio${s.contato ? ` — contato: ${esc(s.contato)}` : ''}.</span></div>`;
}

function telaBloqueado(s) {
  fecharModal();
  $app.innerHTML = `<div class="auth"><div class="auth-card bloqueado">
    <div class="auth-logo"><img src="/logo.png" alt="Hospital Memorial de Pernambuco"></div>
    <div class="cadeado">${ic('lock', 'ic-xl')}</div>
    <h1>Sistema bloqueado</h1>
    <p class="sub">${esc(s.mensagem)}</p>
    ${s.contato ? `<div class="alert" style="justify-content:center"><div><strong>Contato:</strong> ${esc(s.contato)}</div></div>` : ''}
    <p class="auth-note" style="margin-top:1.5rem">Nenhum dado foi apagado. O acesso volta assim que a situação for regularizada.</p>
    <button class="btn btn-outline" style="margin-top:1rem" id="tentar">Tentar novamente</button>
  </div>${credito()}</div>`;
  document.getElementById('tentar').onclick = render;
}

function telaAtivacao(s) {
  fecharModal();
  $app.innerHTML = `<div class="auth"><div class="auth-card ativacao">
    <div class="auth-logo"><img src="/logo.png" alt="Hospital Memorial de Pernambuco"></div>
    <h1>Ativar o sistema</h1>
    <p class="sub">Este computador ainda não está ativado. Envie o código abaixo ao responsável pelo sistema para receber a chave de ativação.</p>
    <div class="codigo-box">
      <span class="codigo-label">Código deste computador</span>
      <div class="codigo-linha"><code id="codigo">${esc(s.codigo_computador)}</code>
        <button class="btn btn-outline btn-sm" id="copiar" type="button">Copiar</button></div>
    </div>
    <div id="auth-msg"></div>
    <form id="f-ativar" novalidate>
      <div><label for="chave">Chave de ativação</label>
        <textarea class="input chave-input" id="chave" rows="3" placeholder="Cole aqui a chave recebida" spellcheck="false" autocomplete="off" required></textarea></div>
      ${s.precisa_senha_dono ? `
      <div class="dono-senha">
        <p><strong>Senha do Painel do Proprietário</strong><br><span>Só o responsável pelo sistema deve preencher. Ela dá acesso à aprovação de cadastros e ao bloqueio.</span></p>
        ${campo('senha-dono', 'Senha do proprietário', 'password', 'lock', 'Mínimo de 8 caracteres', 'autocomplete="new-password" minlength="8"')}
        ${campo('senha-dono2', 'Repita a senha', 'password', 'lock', 'Repita a senha', 'autocomplete="new-password"')}
      </div>` : ''}
      <button class="btn btn-dark" type="submit">Ativar</button>
    </form>
  </div>${credito()}</div>`;
  document.getElementById('copiar').onclick = async (e) => {
    try { await navigator.clipboard.writeText(s.codigo_computador); e.target.textContent = 'Copiado!'; }
    catch { const r = document.createRange(); r.selectNode(document.getElementById('codigo')); getSelection().removeAllRanges(); getSelection().addRange(r); }
  };
  document.getElementById('f-ativar').onsubmit = async (e) => {
    e.preventDefault();
    const corpo = { chave: document.getElementById('chave').value };
    if (s.precisa_senha_dono) {
      const a = document.getElementById('senha-dono').value, b2 = document.getElementById('senha-dono2').value;
      if (a.length < 8) return msgAuth('A senha do proprietário precisa ter pelo menos 8 caracteres.');
      if (a !== b2) return msgAuth('As senhas do proprietário não conferem.');
      corpo.senha_dono = a;
    }
    const b = e.target.querySelector('button[type=submit]');
    b.disabled = true; b.textContent = 'Ativando...';
    try {
      await api('/api/ativacao', { method: 'POST', body: corpo });
      toast('Sistema ativado neste computador!');
      ir('/');
    } catch (err) { msgAuth(err.message); b.disabled = false; b.textContent = 'Ativar'; }
  };
}

const CREDITO = 'Desenvolvido por Esdras Peres Neves de Andrade';
function credito() {
  return `<p class="credito"><strong>GuardaFácil</strong> · ${CREDITO}</p>`;
}

function cabecalho(titulo, sub) {
  return `<div class="page-head"><h1>${titulo}</h1><p>${sub}</p></div>`;
}

// ---------- Armários ----------

async function paginaArmarios($el) {
  const lockers = await api('/api/lockers');
  const livres = lockers.filter((l) => l.status === 'livre').length;
  const ocupados = lockers.filter((l) => l.status === 'ocupado').length;

  $el.innerHTML = `<div class="page"><div class="container">
    ${cabecalho('Armários', `Gerencie os ${TOTAL} armários do guarda-volumes`)}
    <div class="stats3">
      <div class="stat b-blue"><div><p class="stat-label">Total</p><p class="stat-value">${TOTAL}</p></div><div class="stat-icon bg-blue t-blue">${ic('lock', 'ic-lg')}</div></div>
      <div class="stat b-green"><div><p class="stat-label">Livres</p><p class="stat-value t-green">${livres}</p></div><div class="stat-icon bg-green t-green">${ic('unlock', 'ic-lg')}</div></div>
      <div class="stat b-orange"><div><p class="stat-label">Ocupados</p><p class="stat-value t-orange">${ocupados}</p></div><div class="stat-icon bg-orange t-orange">${ic('lock', 'ic-lg')}</div></div>
    </div>
    <div class="card card-body mb-6"><div class="search">${ic('search')}<input class="input" id="busca" placeholder="Buscar por número, colaborador ou setor..." value="${esc(estado.busca)}" autocomplete="off"></div></div>
    <div class="lockers" id="grade"></div>
  </div></div>`;

  const $grade = document.getElementById('grade');
  const desenhar = () => {
    const q = estado.busca.toLowerCase();
    const lista = lockers.filter((l) =>
      String(l.numero).includes(q) ||
      (l.colaborador_atual && l.colaborador_atual.toLowerCase().includes(q)) ||
      (l.setor_atual && l.setor_atual.toLowerCase().includes(q)));
    $grade.innerHTML = lista.length
      ? lista.map((l) => `
        <div class="locker ${l.status}" role="button" tabindex="0" data-num="${l.numero}"
             title="${l.status === 'ocupado' ? esc(`${l.colaborador_atual} — ${l.setor_atual}`) : 'Clique para ocupar'}">
          ${ic(l.status === 'livre' ? 'unlock' : 'lock', 'ic-xl')}
          <p class="locker-num">${l.numero}</p>
          <span class="badge">${l.status === 'livre' ? 'Livre' : 'Ocupado'}</span>
        </div>`).join('')
      : `<div class="empty" style="grid-column:1/-1">Nenhum armário encontrado.</div>`;
  };
  desenhar();

  document.getElementById('busca').addEventListener('input', (e) => { estado.busca = e.target.value; desenhar(); });
  const abrir = (num) => {
    const l = lockers.find((x) => x.numero === Number(num));
    if (l) (l.status === 'livre' ? modalOcupar : modalLiberar)(l);
  };
  $grade.addEventListener('click', (e) => { const c = e.target.closest('.locker'); if (c) abrir(c.dataset.num); });
  $grade.addEventListener('keydown', (e) => {
    const c = e.target.closest('.locker');
    if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); abrir(c.dataset.num); }
  });
}

function abrirModal(html, { wide = false } = {}) {
  $modal.innerHTML = `<div class="modal-bg" id="mbg"><div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}
    <button class="modal-close" data-fechar aria-label="Fechar">${ic('x', 'ic-sm')}</button></div></div>`;
  const bg = document.getElementById('mbg');
  bg.addEventListener('mousedown', (e) => { if (e.target === bg) fecharModal(); });
  bg.querySelectorAll('[data-fechar]').forEach((b) => (b.onclick = fecharModal));
  document.addEventListener('keydown', escFecha);
  return bg.querySelector('.modal');
}
function escFecha(e) { if (e.key === 'Escape' && !document.querySelector('.combo-pop:not(.hidden)')) fecharModal(); }
const limpezas = [];
function fecharModal() {
  $modal.innerHTML = '';
  document.removeEventListener('keydown', escFecha);
  while (limpezas.length) limpezas.pop()();
}

function combo(id, rotulo, icone, placeholder, buscaPh, cabecalhoLista, vazio) {
  return `<div>
    <label class="lbl">${ic(icone, 'ic-sm')}${rotulo}</label>
    <div class="combo" id="${id}">
      <button type="button" class="btn btn-outline combo-btn" role="combobox" aria-expanded="false"><span class="combo-val">${placeholder}</span>${ic('chevron')}</button>
      <div class="combo-pop hidden">
        <div class="combo-search">${ic('search')}<input placeholder="${buscaPh}" autocomplete="off"></div>
        <div class="combo-list" data-heading="${cabecalhoLista}" data-vazio="${vazio}"></div>
      </div>
    </div></div>`;
}

function ligarCombo($raiz, opcoes, icone, placeholder, aoMudar) {
  const btn = $raiz.querySelector('.combo-btn');
  const pop = $raiz.querySelector('.combo-pop');
  const input = pop.querySelector('input');
  const lista = pop.querySelector('.combo-list');
  let valor = '';
  let ativo = -1;

  const definir = (v) => {
    valor = v;
    btn.querySelector('.combo-val').textContent = v || placeholder;
    input.value = v;
    aoMudar(v);
  };
  const desenhar = () => {
    const q = input.value.toLowerCase();
    const itens = opcoes.filter((o) => o.toLowerCase().includes(q));
    let html = '';
    if (!opcoes.length) html = `<div class="combo-empty">${lista.dataset.vazio}</div>`;
    else if (!itens.length) html = `<div class="combo-empty">Nenhum resultado. O valor digitado será usado.</div>`;
    else html = `<div class="combo-heading">${lista.dataset.heading}</div>` +
      itens.map((o, i) => `<button type="button" class="combo-item ${i === ativo ? 'on' : ''}" data-v="${esc(o)}">${ic(icone)}${esc(o)}</button>`).join('');
    lista.innerHTML = html;
  };
  const abrir = () => {
    document.querySelectorAll('.combo-pop').forEach((p) => p !== pop && p.classList.add('hidden'));
    pop.classList.remove('hidden'); btn.setAttribute('aria-expanded', 'true');
    ativo = -1; desenhar(); input.focus();
  };
  const fechar = () => { pop.classList.add('hidden'); btn.setAttribute('aria-expanded', 'false'); };

  btn.onclick = () => (pop.classList.contains('hidden') ? abrir() : fechar());
  input.addEventListener('input', () => { definir(input.value); ativo = -1; desenhar(); });
  input.addEventListener('keydown', (e) => {
    const itens = lista.querySelectorAll('.combo-item');
    if (e.key === 'ArrowDown') { e.preventDefault(); ativo = Math.min(ativo + 1, itens.length - 1); desenhar(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); ativo = Math.max(ativo - 1, 0); desenhar(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (itens[ativo]) definir(itens[ativo].dataset.v); fechar(); btn.focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); fechar(); btn.focus(); }
  });
  $raiz.addEventListener('focusout', (e) => { if (!$raiz.contains(e.relatedTarget)) fechar(); });
  lista.addEventListener('mousedown', (e) => e.preventDefault());
  lista.addEventListener('click', (e) => {
    const it = e.target.closest('.combo-item');
    if (it) definir(it.dataset.v);
    if (it || !e.target.closest('.combo-heading')) fechar();
  });
  const fora = (e) => { if (!$raiz.contains(e.target)) fechar(); };
  document.addEventListener('mousedown', fora);
  limpezas.push(() => document.removeEventListener('mousedown', fora));
  return { get valor() { return valor.trim(); } };
}

async function modalOcupar(l) {
  const sug = await api('/api/sugestoes').catch(() => ({ colaboradores: [], setores: [] }));
  const m = abrirModal(`
    <h3>Ocupar Armário ${l.numero}</h3>
    <div class="modal-body">
      ${combo('c-col', 'Nome do Colaborador *', 'user', 'Selecione ou digite um nome...', 'Buscar ou adicionar colaborador...', 'Colaboradores Cadastrados', 'Digite o nome do colaborador')}
      ${combo('c-set', 'Setor *', 'building', 'Selecione ou digite um setor...', 'Buscar ou adicionar setor...', 'Setores Cadastrados', 'Digite o nome do setor')}
      <div><label class="lbl" for="tel">${ic('phone', 'ic-sm')}Telefone *</label><input class="input" id="tel" placeholder="(81) 99999-9999" inputmode="tel" autocomplete="off" required><p class="campo-erro hidden" id="tel-erro">Informe DDD + número, por exemplo (81) 99999-9999.</p></div>
    </div>
    <div class="modal-foot"><button class="btn btn-outline" data-fechar>Cancelar</button><button class="btn btn-primary" id="confirmar" disabled>Confirmar</button></div>`);
  m.querySelectorAll('[data-fechar]').forEach((b) => (b.onclick = fecharModal));
  const btn = m.querySelector('#confirmar');
  const telOk = () => { const d = m.querySelector('#tel').value.replace(/\D/g, ''); return d.length >= 10 && d.length <= 11; };
  const atualizar = () => { btn.disabled = !(col.valor && set.valor && telOk()); };
  const col = ligarCombo(m.querySelector('#c-col'), sug.colaboradores, 'user', 'Selecione ou digite um nome...', atualizar);
  const set = ligarCombo(m.querySelector('#c-set'), sug.setores, 'building', 'Selecione ou digite um setor...', atualizar);
  const tel = m.querySelector('#tel');
  tel.addEventListener('input', () => { tel.value = mascaraTelefone(tel.value); m.querySelector('#tel-erro').classList.add('hidden'); atualizar(); });
  tel.addEventListener('blur', () => { if (tel.value && !telOk()) m.querySelector('#tel-erro').classList.remove('hidden'); });

  btn.onclick = async () => {
    if (!col.valor || !set.valor || !telOk()) return alert('Por favor, preencha nome, setor e telefone');
    btn.disabled = true; btn.textContent = 'Salvando...';
    try {
      await api(`/api/lockers/${l.numero}/ocupar`, { method: 'POST', body: { colaborador: col.valor, setor: set.valor, telefone: tel.value } });
      fecharModal();
      toast(`Armário ${l.numero} ocupado com sucesso!`);
      render();
    } catch (e) {
      btn.disabled = false; btn.textContent = 'Confirmar';
      toast(e.message, 'error');
    }
  };
}

function mascaraTelefone(v) {
  const d = v.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

function modalLiberar(l) {
  const m = abrirModal(`
    <h3>Liberar Armário ${l.numero}</h3>
    <div class="modal-body tight">
      <div class="alert">${ic('alert', 'ic-sm')}<div><strong>Colaborador:</strong> ${esc(l.colaborador_atual)}</div></div>
      <div class="alert"><div><strong>Setor:</strong> ${esc(l.setor_atual)}</div></div>
      ${l.telefone_atual ? `<div class="alert"><div><strong>Telefone:</strong> ${esc(l.telefone_atual)}</div></div>` : ''}
      <div class="alert"><div><strong>Desde:</strong> ${fmtDataHora(l.hora_inicio)}</div></div>
      <div class="alert"><div><strong>Tempo de uso:</strong> <span id="tempo">${tempoDesde(l.hora_inicio)}</span></div></div>
    </div>
    <div class="modal-foot"><button class="btn btn-outline" data-fechar>Cancelar</button><button class="btn btn-green" id="liberar">Liberar Armário</button></div>`);
  m.querySelectorAll('[data-fechar]').forEach((b) => (b.onclick = fecharModal));
  const timer = setInterval(() => {
    const t = document.getElementById('tempo');
    if (!t) return clearInterval(timer);
    t.textContent = tempoDesde(l.hora_inicio);
  }, 15000);
  const btn = m.querySelector('#liberar');
  btn.onclick = async () => {
    btn.disabled = true; btn.textContent = 'Liberando...';
    try {
      await api(`/api/lockers/${l.numero}/liberar`, { method: 'POST' });
      fecharModal();
      toast(`Armário ${l.numero} liberado com sucesso!`);
      render();
    } catch (e) {
      btn.disabled = false; btn.textContent = 'Liberar Armário';
      toast(e.message, 'error');
    }
  };
}

// ---------- Histórico ----------

async function paginaHistorico($el) {
  const usos = await api('/api/usages');
  $el.innerHTML = `<div class="page"><div class="container">
    ${cabecalho('Histórico de Uso', 'Registro completo de todos os usos dos armários')}
    <div class="card card-body mb-6"><div class="search">${ic('search')}<input class="input" id="busca-h" placeholder="Buscar por armário, colaborador, setor ou telefone..." value="${esc(estado.buscaHistorico)}" autocomplete="off"></div></div>
    <div class="card"><div class="card-head"><h3 class="card-title" id="qtd"></h3></div><div class="card-body"><div class="table-wrap" id="tabela"></div></div></div>
  </div></div>`;

  const desenhar = () => {
    const q = estado.buscaHistorico.toLowerCase();
    const lista = usos.filter((u) =>
      String(u.numero_armario).includes(q) ||
      (u.colaborador || '').toLowerCase().includes(q) ||
      (u.setor || '').toLowerCase().includes(q) ||
      (u.telefone && u.telefone.includes(q)));
    document.getElementById('qtd').textContent = `Registros (${lista.length})`;
    document.getElementById('tabela').innerHTML = lista.length ? `
      <table><thead><tr><th>Armário</th><th>Colaborador</th><th>Setor</th><th>Telefone</th><th>Entrada</th><th>Saída</th><th>Tempo</th></tr></thead>
      <tbody>${lista.map((u) => `<tr>
        <td><span class="badge-outline">${u.numero_armario}</span></td>
        <td><div class="cell-ic">${ic('user')}${esc(u.colaborador)}</div></td>
        <td><div class="cell-ic">${ic('building')}${esc(u.setor)}</div></td>
        <td>${esc(u.telefone || '—')}</td>
        <td class="cell-date">${fmtData(u.hora_entrada)}<small>${fmtHora(u.hora_entrada)}</small></td>
        <td class="cell-date">${fmtData(u.hora_saida)}<small>${fmtHora(u.hora_saida)}</small></td>
        <td><div class="cell-ic">${ic('clock')}${esc(u.tempo_uso || '—')}</div></td>
      </tr>`).join('')}</tbody></table>`
      : `<div class="empty">${usos.length ? 'Nenhum registro encontrado para esta busca.' : 'Nenhum uso registrado ainda. O histórico aparece aqui quando um armário é liberado.'}</div>`;
  };
  desenhar();
  document.getElementById('busca-h').addEventListener('input', (e) => { estado.buscaHistorico = e.target.value; desenhar(); });
}

// ---------- Dashboard ----------

async function paginaDashboard($el) {
  const [lockers, usos] = await Promise.all([api('/api/lockers'), api('/api/usages?limit=100')]);
  const livres = lockers.filter((l) => l.status === 'livre').length;
  const ocupados = lockers.filter((l) => l.status === 'ocupado').length;
  const taxa = ((ocupados / TOTAL) * 100).toFixed(1);
  const hoje = new Date().toDateString();
  const usosHoje = usos.filter((u) => new Date(u.hora_entrada).toDateString() === hoje).length;
  const media = usos.length ? usos.reduce((s, u) => s + minutosDe(u.tempo_uso), 0) / usos.length : 0;
  const colaboradores = new Set(usos.map((u) => u.colaborador)).size;
  const porSetor = Object.entries(usos.reduce((a, u) => ((a[u.setor] = (a[u.setor] || 0) + 1), a), {}))
    .map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 8);

  const kpi = (titulo, icone, cor, valor, sub) => `
    <div class="card kpi"><div class="card-head"><span>${titulo}</span><span class="${cor}">${ic(icone, 'ic-sm')}</span></div>
    <div class="card-body"><div class="kpi-value">${valor}</div><p class="kpi-sub">${sub}</p></div></div>`;

  $el.innerHTML = `<div class="page"><div class="container">
    ${cabecalho('Dashboard', 'Visão geral e estatísticas do sistema')}
    <div class="stats4">
      ${kpi('Taxa de Ocupação', 'trending', 't-blue', `${taxa}%`, `${ocupados} de ${TOTAL} armários`)}
      ${kpi('Usos Hoje', 'lock', 't-green', usosHoje, 'Registros de hoje')}
      ${kpi('Tempo Médio', 'clock', 't-purple', fmtMinutos(media), 'Por uso')}
      ${kpi('Colaboradores', 'users', 't-orange', colaboradores, 'Usuários únicos')}
    </div>
    <div class="charts">
      <div class="card"><div class="card-head"><h3 class="card-title">Status dos Armários</h3></div><div class="card-body"><div class="chart-box">${graficoPizza([
        { name: 'Livres', value: livres, color: '#10b981' },
        { name: 'Ocupados', value: ocupados, color: '#f97316' },
      ])}</div></div></div>
      <div class="card"><div class="card-head"><h3 class="card-title">Usos por Setor (Top 8)</h3></div><div class="card-body"><div class="chart-box">${graficoBarras(porSetor)}</div></div></div>
    </div>
    <div class="card"><div class="card-head"><h3 class="card-title">Últimos Usos</h3></div><div class="card-body">
      ${usos.length ? `<div class="recent">${usos.slice(0, 10).map((u) => `
        <div class="recent-item">
          <div class="recent-left"><div class="num-tile">${u.numero_armario}</div><div><p style="font-weight:500">${esc(u.colaborador)}</p><p class="muted" style="font-size:.875rem">${esc(u.setor)}</p></div></div>
          <div class="recent-right"><p>${esc(u.tempo_uso || '—')}</p><p>${fmtData(u.hora_entrada)}</p></div>
        </div>`).join('')}</div>` : '<div class="empty">Nenhum uso registrado ainda.</div>'}
    </div></div>
  </div></div>`;
}

function graficoPizza(dados) {
  const total = dados.reduce((s, d) => s + d.value, 0);
  const W = 480, H = 300, cx = W / 2, cy = H / 2, r = 100;
  if (!total) return '<div class="empty">Sem dados</div>';
  let ang = 0; // começa às 3h e gira no sentido anti-horário, como no Recharts
  let fatias = '', rotulos = '';
  for (const d of dados) {
    if (!d.value) continue;
    const a = (d.value / total) * Math.PI * 2;
    const p = (t) => [cx + r * Math.cos(-t), cy + r * Math.sin(-t)];
    const [x1, y1] = p(ang), [x2, y2] = p(ang + a);
    const grande = a > Math.PI ? 1 : 0;
    const path = d.value === total
      ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${d.color}"/>`
      : `<path d="M${cx},${cy} L${x1},${y1} A${r},${r} 0 ${grande} 0 ${x2},${y2} Z" fill="${d.color}" stroke="#fff" stroke-width="1"/>`;
    fatias += `<g><title>${esc(d.name)}: ${d.value}</title>${path}</g>`;
    const meio = ang + a / 2;
    const lx = cx + (r + 24) * Math.cos(-meio), ly = cy + (r + 24) * Math.sin(-meio);
    const ancora = Math.cos(-meio) >= 0 ? 'start' : 'end';
    rotulos += `<text x="${lx}" y="${ly}" fill="${d.color}" font-size="15" text-anchor="${ancora}" dominant-baseline="central">${esc(d.name)}: ${d.value} (${Math.round((d.value / total) * 100)}%)</text>`;
    ang += a;
  }
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Status dos armários">${fatias}${rotulos}</svg>`;
}

function graficoBarras(dados) {
  if (!dados.length) return '<div class="empty">Sem dados</div>';
  const W = 480, H = 300, ml = 40, mr = 10, mt = 10, mb = 80;
  const iw = W - ml - mr, ih = H - mt - mb;
  const max = Math.max(...dados.map((d) => d.value));
  const passo = max <= 4 ? 0.5 : max <= 10 ? 2 : Math.ceil(max / 5 / 5) * 5;
  const topo = Math.ceil(max / passo) * passo || 1;
  let grade = '', eixoY = '';
  for (let v = 0; v <= topo + 1e-9; v += passo) {
    const y = mt + ih - (v / topo) * ih;
    grade += `<line x1="${ml}" x2="${W - mr}" y1="${y}" y2="${y}" stroke="#ccc" stroke-dasharray="3 3"/>`;
    eixoY += `<text x="${ml - 8}" y="${y}" font-size="13" fill="#666" text-anchor="end" dominant-baseline="central">${+v.toFixed(1)}</text><line x1="${ml - 5}" x2="${ml}" y1="${y}" y2="${y}" stroke="#666"/>`;
  }
  const bw = iw / dados.length;
  const barras = dados.map((d, i) => {
    const largura = Math.min(bw * 0.8, 64);
    const tx = ml + i * bw + bw / 2;
    const h = (d.value / topo) * ih, x = tx - largura / 2, y = mt + ih - h;
    return `<g><title>${esc(d.name)}: ${d.value}</title><rect x="${x}" y="${y}" width="${largura}" height="${h}" fill="#3b82f6" rx="4"/></g>
      <line x1="${tx}" x2="${tx}" y1="${mt + ih}" y2="${mt + ih + 6}" stroke="#666"/>
      <text transform="translate(${tx},${mt + ih + 14}) rotate(-45)" font-size="13" fill="#666" text-anchor="end">${esc(d.name.length > 16 ? d.name.slice(0, 15) + '…' : d.name)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Usos por setor">${grade}
    <line x1="${ml}" x2="${ml}" y1="${mt}" y2="${mt + ih}" stroke="#666"/><line x1="${ml}" x2="${W - mr}" y1="${mt + ih}" y2="${mt + ih}" stroke="#666"/>
    ${eixoY}${barras}</svg>`;
}

// ---------- Relatórios ----------

async function paginaRelatorios($el) {
  if (estado.usuario.role !== 'admin') {
    $el.innerHTML = `<div class="page"><div class="card denied"><div class="card-head"><h3 class="card-title">${ic('shield', 'ic-lg')}Acesso Restrito</h3></div><div class="card-body"><p>Esta página é exclusiva para administradores.</p></div></div></div>`;
    return;
  }
  const usos = await api('/api/usages');
  const f = estado.filtros;
  const colaboradores = [...new Set(usos.map((u) => u.colaborador).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const setores = [...new Set(usos.map((u) => u.setor).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const opt = (lista, sel) => `<option value="todos">Todos</option>` + lista.map((v) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(v)}</option>`).join('');

  $el.innerHTML = `<div class="page"><div class="container">
    ${cabecalho('Relatórios', 'Gere relatórios personalizados em PDF')}
    <div class="card mb-6"><div class="card-head"><h3 class="card-title">Filtros</h3></div><div class="card-body">
      <div class="filters">
        <div><label for="f-ini">Data Início</label><input type="date" class="input" id="f-ini" value="${f.inicio}"></div>
        <div><label for="f-fim">Data Fim</label><input type="date" class="input" id="f-fim" value="${f.fim}"></div>
        <div><label for="f-col">Colaborador</label><select class="input" id="f-col">${opt(colaboradores, f.colaborador)}</select></div>
        <div><label for="f-set">Setor</label><select class="input" id="f-set">${opt(setores, f.setor)}</select></div>
      </div>
      <div class="actions"><button class="btn btn-outline" id="limpar">Limpar</button><button class="btn btn-red" id="pdf">${ic('printer', 'ic-sm')}Gerar PDF</button></div>
    </div></div>
    <div class="stats4" id="resumo"></div>
    <div class="card"><div class="card-head"><h3 class="card-title" id="qtd-r"></h3></div><div class="card-body"><div class="table-wrap" id="tabela-r"></div></div></div>
  </div></div>`;

  const filtrar = () => usos.filter((u) => {
    const d = new Date(u.hora_entrada);
    if (f.inicio && d < new Date(f.inicio + 'T00:00:00')) return false;
    if (f.fim && d > new Date(f.fim + 'T23:59:59.999')) return false;
    if (f.colaborador !== 'todos' && u.colaborador !== f.colaborador) return false;
    if (f.setor !== 'todos' && u.setor !== f.setor) return false;
    return true;
  });

  const desenhar = () => {
    const x = filtrar();
    const media = x.length ? x.reduce((s, u) => s + minutosDe(u.tempo_uso), 0) / x.length : 0;
    const card = (t, v) => `<div class="card"><div class="card-head"><h3 class="card-title" style="font-size:.875rem">${t}</h3></div><div class="card-body"><div class="big-num">${v}</div></div></div>`;
    document.getElementById('resumo').innerHTML =
      card('Total de Usos', x.length) +
      card('Colaboradores', new Set(x.map((u) => u.colaborador)).size) +
      card('Tempo Médio', fmtMinutos(media)) +
      card('Setores', new Set(x.map((u) => u.setor)).size);
    document.getElementById('qtd-r').textContent = `Dados (${x.length} registros)`;
    document.getElementById('tabela-r').innerHTML = x.length ? `
      <table><thead><tr><th>Armário</th><th>Colaborador</th><th>Setor</th><th>Entrada</th><th>Saída</th><th>Tempo</th></tr></thead>
      <tbody>${x.map((u) => `<tr><td><span class="badge-outline">${u.numero_armario}</span></td><td>${esc(u.colaborador)}</td><td>${esc(u.setor)}</td>
        <td>${fmtDataHora(u.hora_entrada)}</td><td>${fmtDataHora(u.hora_saida)}</td><td><span class="badge-gray">${esc(u.tempo_uso || '—')}</span></td></tr>`).join('')}</tbody></table>`
      : '<div class="empty">Nenhum registro para os filtros escolhidos.</div>';
  };
  desenhar();

  const ligar = (id, campo) => document.getElementById(id).addEventListener('change', (e) => { f[campo] = e.target.value; desenhar(); });
  ligar('f-ini', 'inicio'); ligar('f-fim', 'fim'); ligar('f-col', 'colaborador'); ligar('f-set', 'setor');
  document.getElementById('limpar').onclick = () => { Object.assign(f, { inicio: '', fim: '', colaborador: 'todos', setor: 'todos' }); render(); };
  document.getElementById('pdf').onclick = () => gerarPdf(filtrar(), f);
}

function gerarPdf(x, f) {
  if (!x.length) return alert('Não há dados para exportar.');
  const contar = (campo) => Object.entries(x.reduce((a, u) => (u[campo] && (a[u[campo]] = (a[u[campo]] || 0) + 1), a), {}))
    .sort(([, a], [, b]) => b - a).slice(0, 5);
  const topCol = contar('colaborador'), topSet = contar('setor');
  const media = x.reduce((s, u) => s + minutosDe(u.tempo_uso), 0) / x.length;
  const agora = new Date();
  const geradoEm = `${fmtData(agora)} às ${fmtHora(agora)}`;
  const dataBr = (s) => s.split('-').reverse().join('/');
  const periodo = f.inicio && f.fim ? `${dataBr(f.inicio)} até ${dataBr(f.fim)}`
    : f.inicio ? `A partir de ${dataBr(f.inicio)}` : f.fim ? `Até ${dataBr(f.fim)}` : 'Todo o período';
  const top = (titulo, lista) => lista.length ? `<div class="top-list"><h3>${titulo}</h3>${lista.map(([n, q], i) =>
    `<div class="top-item"><span class="top-item-name">${i + 1}. ${esc(n)}</span><span class="top-item-value">${q} uso${q > 1 ? 's' : ''}</span></div>`).join('')}</div>` : '';

  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Relatório GuardaFácil</title><style>
    *{margin:0;padding:0;box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;padding:20px;background:#f8f9fa;color:#333}
    .no-print{position:fixed;top:20px;right:20px;z-index:1000}
    .print-button{background:linear-gradient(135deg,#2563eb 0%,#1e40af 100%);color:#fff;border:none;padding:15px 30px;border-radius:10px;font-size:16px;font-weight:bold;cursor:pointer;box-shadow:0 4px 12px rgba(37,99,235,.3)}
    .print-button:hover{background:linear-gradient(135deg,#1e40af 0%,#1e3a8a 100%)}
    @media print{body{background:#fff;padding:0}.no-print{display:none!important}.page-break{page-break-before:always}.container{box-shadow:none!important}}
    .container{max-width:1200px;margin:0 auto;background:#fff;padding:40px;border-radius:10px;box-shadow:0 2px 10px rgba(0,0,0,.1)}
    .header{text-align:center;margin-bottom:40px;padding-bottom:25px;border-bottom:4px solid #2563eb}
    .header img{height:90px;margin-bottom:10px}
    .header h1{color:#1e40af;font-size:32px;margin-bottom:10px}.header h2{color:#64748b;font-size:20px;font-weight:normal;margin-bottom:15px}
    .header .info{color:#475569;font-size:14px;line-height:1.8}
    .section{margin-bottom:35px}.section-title{font-size:20px;font-weight:bold;color:#1e40af;margin-bottom:20px;padding-bottom:10px;border-bottom:2px solid #e2e8f0}
    .stats-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:20px;margin-bottom:35px}
    .stat-card{background:linear-gradient(135deg,#3b82f6 0%,#2563eb 100%);color:#fff;padding:25px;border-radius:12px;text-align:center;box-shadow:0 4px 6px rgba(0,0,0,.1);-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .stat-card:nth-child(2){background:linear-gradient(135deg,#10b981 0%,#059669 100%)}.stat-card:nth-child(3){background:linear-gradient(135deg,#8b5cf6 0%,#7c3aed 100%)}.stat-card:nth-child(4){background:linear-gradient(135deg,#f97316 0%,#ea580c 100%)}
    .stat-value{font-size:36px;font-weight:bold;margin-bottom:8px}.stat-label{font-size:14px;opacity:.95;text-transform:uppercase;letter-spacing:.5px}
    .top-lists{display:grid;grid-template-columns:1fr 1fr;gap:25px;margin-bottom:35px}
    .top-list{background:#f8fafc;padding:20px;border-radius:10px;border:1px solid #e2e8f0}.top-list h3{color:#1e40af;font-size:16px;margin-bottom:15px}
    .top-item{display:flex;justify-content:space-between;align-items:center;padding:10px;margin-bottom:8px;background:#fff;border-radius:6px;border-left:4px solid #3b82f6}
    .top-item:nth-of-type(1){border-left-color:#f59e0b}.top-item:nth-of-type(2){border-left-color:#94a3b8}.top-item:nth-of-type(3){border-left-color:#cd7f32}
    .top-item-name{font-weight:600;color:#1e293b}.top-item-value{background:#3b82f6;color:#fff;padding:4px 12px;border-radius:20px;font-weight:bold;font-size:14px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    table{width:100%;border-collapse:collapse;margin-top:20px;background:#fff;border-radius:8px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.05)}
    thead{background:#1e40af;color:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}th{padding:15px;text-align:left;text-transform:uppercase;font-size:12px;letter-spacing:.5px}
    td{padding:12px 15px;border-bottom:1px solid #e2e8f0;color:#475569}tbody tr:last-child td{border-bottom:none}
    .badge{display:inline-block;padding:4px 10px;border-radius:6px;font-size:12px;font-weight:bold;background:#e0e7ff;color:#3730a3;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .footer{margin-top:50px;padding-top:25px;border-top:2px solid #e2e8f0;text-align:center;color:#64748b;font-size:13px}.footer p{margin:5px 0}
  </style></head><body>
  <div class="no-print"><button class="print-button" onclick="window.print()">🖨️ Imprimir Relatório</button></div>
  <div class="container">
    <div class="header">
      <img src="${location.origin}/logo.png" alt="">
      <h1>🏥 HOSPITAL MEMORIAL DE PERNAMBUCO</h1>
      <h2>Relatório Detalhado de Guarda-Volumes</h2>
      <div class="info"><p><strong>Data de Geração:</strong> ${geradoEm}</p><p><strong>Período:</strong> ${periodo}</p>
        ${f.colaborador !== 'todos' ? `<p><strong>Colaborador:</strong> ${esc(f.colaborador)}</p>` : ''}
        ${f.setor !== 'todos' ? `<p><strong>Setor:</strong> ${esc(f.setor)}</p>` : ''}</div>
    </div>
    <div class="section"><h3 class="section-title">📊 Resumo Estatístico</h3><div class="stats-grid">
      <div class="stat-card"><div class="stat-value">${x.length}</div><div class="stat-label">Total de Usos</div></div>
      <div class="stat-card"><div class="stat-value">${new Set(x.map((u) => u.colaborador)).size}</div><div class="stat-label">Colaboradores</div></div>
      <div class="stat-card"><div class="stat-value">${fmtMinutos(media)}</div><div class="stat-label">Tempo Médio</div></div>
      <div class="stat-card"><div class="stat-value">${new Set(x.map((u) => u.setor)).size}</div><div class="stat-label">Setores</div></div>
    </div></div>
    ${topCol.length || topSet.length ? `<div class="section"><h3 class="section-title">🏆 Top 5 Rankings</h3><div class="top-lists">
      ${top('👥 Colaboradores com Mais Usos', topCol)}${top('🏢 Setores com Mais Usos', topSet)}</div></div>` : ''}
    <div class="section page-break"><h3 class="section-title">📋 Registros Detalhados (${x.length} registros)</h3>
      <table><thead><tr><th>Armário</th><th>Colaborador</th><th>Setor</th><th>Data Entrada</th><th>Hora Entrada</th><th>Data Saída</th><th>Hora Saída</th><th>Tempo Uso</th></tr></thead>
      <tbody>${x.map((u) => `<tr><td><span class="badge">${u.numero_armario}</span></td><td><strong>${esc(u.colaborador)}</strong></td><td>${esc(u.setor)}</td>
        <td>${fmtData(u.hora_entrada)}</td><td>${fmtHora(u.hora_entrada)}</td><td>${fmtData(u.hora_saida)}</td><td>${fmtHora(u.hora_saida)}</td><td><strong>${esc(u.tempo_uso || '')}</strong></td></tr>`).join('')}</tbody></table>
    </div>
    <div class="footer"><p><strong>HOSPITAL MEMORIAL DE PERNAMBUCO</strong></p><p>GuardaFácil — Sistema de Gestão de Guarda-Volumes</p><p>Desenvolvido por Esdras Peres Neves de Andrade</p>
      <p>Documento gerado automaticamente em ${geradoEm}</p><p style="margin-top:15px;font-size:11px">Este relatório contém informações confidenciais e de uso interno.</p></div>
  </div></body></html>`;

  const w = window.open('', '_blank');
  if (!w) return alert('Por favor, permita pop-ups para gerar o relatório.');
  w.document.write(html);
  w.document.close();
}

// ---------- Login / Cadastro ----------

function telaAuth(titulo, sub, corpo, rodape) {
  $app.innerHTML = `<div class="auth"><div class="auth-card">
    <div class="auth-logo"><img src="/logo.png" alt="Hospital Memorial de Pernambuco"></div>
    <h1>${titulo}</h1><p class="sub">${sub}</p>
    <div id="auth-msg"></div>${corpo}<div class="auth-links">${rodape}</div>
  </div>${credito()}</div>`;
}
function msgAuth(texto, tipo = 'error') {
  document.getElementById('auth-msg').innerHTML = texto ? `<div class="alert alert-${tipo}" style="margin-bottom:1rem">${ic(tipo === 'error' ? 'alert' : 'check', 'ic-sm')}<div>${esc(texto)}</div></div>` : '';
}
const campo = (id, rotulo, tipo, icone, ph, extra = '') =>
  `<div><label for="${id}">${rotulo}</label><div class="field">${ic(icone)}<input class="input" id="${id}" name="${id}" type="${tipo}" placeholder="${ph}" required ${extra}></div></div>`;

function depoisDoLogin(u) {
  estado.usuario = u;
  const de = new URLSearchParams(location.search).get('from');
  ir(de && de.startsWith('/') && !de.startsWith('//') ? de : '/');
}

function telaLogin() {
  telaAuth('Bem-vindo ao GuardaFácil', 'Entre para continuar', `
    <form id="f-login" novalidate>
      ${campo('email', 'E-mail', 'email', 'mail', 'voce@exemplo.com', 'autocomplete="email" autofocus')}
      ${campo('senha', 'Senha', 'password', 'lock', '••••••••', 'autocomplete="current-password"')}
      <button class="btn btn-dark" type="submit">Entrar</button>
    </form>`,
    `<a href="/forgot-password" data-link class="soft">Esqueceu a senha?</a><span>Não tem conta? <a href="/register" data-link>Cadastre-se</a></span>`);
  document.getElementById('f-login').onsubmit = async (e) => {
    e.preventDefault();
    const b = e.target.querySelector('button');
    b.disabled = true; b.textContent = 'Entrando...';
    try {
      depoisDoLogin(await api('/api/auth/login', { method: 'POST', body: { email: e.target.email.value, password: e.target.senha.value } }));
    } catch (err) { msgAuth(err.message); b.disabled = false; b.textContent = 'Entrar'; }
  };
}

function telaCadastro() {
  telaAuth('Criar conta', 'Cadastre-se para acessar o GuardaFácil', `
    <form id="f-cad" novalidate>
      ${campo('nome', 'Nome completo', 'text', 'user', 'Seu nome', 'autocomplete="name" autofocus')}
      ${campo('email', 'E-mail', 'email', 'mail', 'voce@exemplo.com', 'autocomplete="email"')}
      ${campo('senha', 'Senha', 'password', 'lock', 'Mínimo de 6 caracteres', 'autocomplete="new-password" minlength="6"')}
      <button class="btn btn-dark" type="submit">Criar conta</button>
      <p class="auth-note">Depois de criada, a conta precisa ser aprovada para poder entrar.</p>
    </form>`,
    `<span></span><span>Já tem conta? <a href="/login" data-link>Entrar</a></span>`);
  document.getElementById('f-cad').onsubmit = async (e) => {
    e.preventDefault();
    const b = e.target.querySelector('button');
    b.disabled = true; b.textContent = 'Criando...';
    try {
      const r = await api('/api/auth/register', { method: 'POST', body: { full_name: e.target.nome.value, email: e.target.email.value, password: e.target.senha.value } });
      if (r && r.pendente) {
        e.target.reset();
        e.target.classList.add('hidden');
        msgAuth(r.mensagem, 'success');
        return;
      }
      depoisDoLogin(r);
    } catch (err) { msgAuth(err.message); b.disabled = false; b.textContent = 'Criar conta'; }
  };
}

function telaEsqueci() {
  telaAuth('Esqueceu a senha?', 'Peça ao responsável pelo sistema para redefinir a sua senha. Ele faz isso pelo Painel do Proprietário.', '',
    `<span></span><a href="/login" data-link>Voltar para o login</a>`);
}

render();
