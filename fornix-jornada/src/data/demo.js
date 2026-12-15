// Modo demonstração: tudo fica salvo no navegador (localStorage).
const CHAVE = 'fornix-jornada-demo-v1';

const novoId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));

function emHoras(base, dias, hora) {
  const d = new Date(base);
  d.setDate(d.getDate() + dias);
  d.setHours(hora, 0, 0, 0);
  return d.toISOString();
}

function dadosIniciais() {
  const hoje = new Date();
  const unidades = [
    { id: 'u1', nome: 'Hospital Central', endereco: 'Av. Principal, 1000', lat: -1.4558, lng: -48.4902, raio_m: 150 },
    { id: 'u2', nome: 'UPA Zona Norte', endereco: 'Rua das Flores, 250', lat: -1.4012, lng: -48.4705, raio_m: 120 },
  ];
  const profissionais = [
    { id: 'p1', nome: 'Ana Lima', categoria: 'Médico', registro: 'CRM 00000', email: 'ana@exemplo.com', valor_hora: 120, ativo: true },
    { id: 'p2', nome: 'Bruno Costa', categoria: 'Médico', registro: 'CRM 00001', email: 'bruno@exemplo.com', valor_hora: 110, ativo: true },
    { id: 'p3', nome: 'Carla Souza', categoria: 'Enfermeiro', registro: 'COREN 00002', email: 'carla@exemplo.com', valor_hora: 45, ativo: true },
    { id: 'p4', nome: 'Diego Alves', categoria: 'Técnico de enfermagem', registro: 'COREN 00003', email: 'diego@exemplo.com', valor_hora: 28, ativo: true },
  ];
  const plantoes = [];
  const registros = [];
  const escala = [
    ['p1', 'u1', 'UTI Adulto', 7, 19],
    ['p2', 'u1', 'UTI Adulto', 19, 7],
    ['p3', 'u2', 'Emergência', 7, 19],
    ['p4', 'u2', 'Emergência', 19, 7],
  ];
  for (let dia = -10; dia <= 10; dia++) {
    escala.forEach(([prof, uni, setor, ini, fim], i) => {
      if ((dia + i) % 2 !== 0) return; // dia sim, dia não
      const inicio = emHoras(hoje, dia, ini);
      const termino = emHoras(hoje, fim < ini ? dia + 1 : dia, fim);
      const id = novoId();
      plantoes.push({ id, profissional_id: prof, unidade_id: uni, setor, inicio, fim: termino, status: 'agendado' });
      if (new Date(termino) < hoje) {
        const u = unidades.find((x) => x.id === uni);
        const faltaSaida = dia === -3 && prof === 'p2';
        registros.push({ id: novoId(), plantao_id: id, profissional_id: prof, tipo: 'entrada', registrado_em: new Date(new Date(inicio).getTime() - 5 * 60000).toISOString(), lat: u.lat, lng: u.lng, distancia_m: 12, dentro_area: true, metodo: 'gps' });
        if (!faltaSaida) registros.push({ id: novoId(), plantao_id: id, profissional_id: prof, tipo: 'saida', registrado_em: new Date(new Date(termino).getTime() + 8 * 60000).toISOString(), lat: u.lat, lng: u.lng, distancia_m: 20, dentro_area: true, metodo: 'gps' });
      }
    });
  }
  // Garante que a Ana tenha um plantão começando agora, para demonstrar o ponto.
  const ini = new Date(hoje);
  ini.setMinutes(0, 0, 0);
  ini.setHours(ini.getHours() + 1);
  const fim = new Date(ini.getTime() + 12 * 3600000);
  const atual = { id: novoId(), profissional_id: 'p1', unidade_id: 'u1', setor: 'UTI Adulto', inicio: ini.toISOString(), fim: fim.toISOString(), status: 'agendado' };
  const colide = (p) => p.profissional_id === 'p1' && new Date(p.inicio) < fim && ini < new Date(p.fim);
  const removidos = new Set(plantoes.filter(colide).map((p) => p.id));
  const plantoesFinais = [...plantoes.filter((p) => !removidos.has(p.id)), atual];
  const registrosFinais = registros.filter((r) => !removidos.has(r.plantao_id));

  return { unidades, profissionais, plantoes: plantoesFinais, registros_ponto: registrosFinais, sessao: null };
}

function ler() {
  const bruto = localStorage.getItem(CHAVE);
  if (bruto) return JSON.parse(bruto);
  const d = dadosIniciais();
  localStorage.setItem(CHAVE, JSON.stringify(d));
  return d;
}
const gravar = (d) => localStorage.setItem(CHAVE, JSON.stringify(d));

export const demo = {
  modo: 'demo',
  async listar(tabela) {
    return ler()[tabela] || [];
  },
  async inserir(tabela, obj) {
    const d = ler();
    const item = { id: novoId(), ...obj };
    d[tabela] = [...(d[tabela] || []), item];
    gravar(d);
    return item;
  },
  async atualizar(tabela, id, campos) {
    const d = ler();
    d[tabela] = d[tabela].map((x) => (x.id === id ? { ...x, ...campos } : x));
    gravar(d);
  },
  async remover(tabela, id) {
    const d = ler();
    d[tabela] = d[tabela].filter((x) => x.id !== id);
    gravar(d);
  },
  async usuarioAtual() {
    return ler().sessao;
  },
  async entrarDemo(papel) {
    const d = ler();
    d.sessao =
      papel === 'gestor'
        ? { id: 'demo-gestor', nome: 'Gestor(a) de demonstração', email: 'gestor@exemplo.com', papel: 'gestor' }
        : { id: 'demo-ana', nome: 'Ana Lima', email: 'ana@exemplo.com', papel: 'profissional', profissional_id: 'p1' };
    gravar(d);
    return d.sessao;
  },
  async sair() {
    const d = ler();
    d.sessao = null;
    gravar(d);
  },
  async reiniciar() {
    localStorage.removeItem(CHAVE);
  },
};
