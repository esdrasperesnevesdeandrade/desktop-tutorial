import { horasEntre } from './escala.js';

/** Plantões cujo início cai no mês `aaaa-mm`. */
export function plantoesDoMes(plantoes, mes) {
  return plantoes.filter((p) => p.status !== 'cancelado' && p.inicio.slice(0, 7) === mes);
}

/**
 * Horas trabalhadas de um plantão a partir do ponto.
 * Usa a primeira entrada e a última saída registradas.
 * Sem entrada ou sem saída: devolve null (pendência).
 */
export function horasTrabalhadas(plantao, registros) {
  const doPlantao = registros.filter((r) => r.plantao_id === plantao.id);
  const entradas = doPlantao.filter((r) => r.tipo === 'entrada').map((r) => r.registrado_em).sort();
  const saidas = doPlantao.filter((r) => r.tipo === 'saida').map((r) => r.registrado_em).sort();
  if (!entradas.length || !saidas.length) return null;
  const h = horasEntre(entradas[0], saidas[saidas.length - 1]);
  return h > 0 ? h : null;
}

/**
 * Regra de pagamento: paga as horas da escala quando o ponto confirma o plantão
 * (entrada e saída registradas). Horas a mais só contam com aprovação (não nesta versão).
 * Plantão sem ponto completo fica pendente e não entra no valor.
 */
export function calcularRepasse({ mes, profissionais, plantoes, registros }) {
  const doMes = plantoesDoMes(plantoes, mes);
  const linhas = profissionais.map((prof) => {
    const seus = doMes.filter((p) => p.profissional_id === prof.id);
    let horasPagas = 0;
    let confirmados = 0;
    const pendentes = [];
    for (const p of seus) {
      const trabalhadas = horasTrabalhadas(p, registros);
      if (trabalhadas === null) {
        if (new Date(p.fim) < new Date()) pendentes.push(p);
        continue;
      }
      confirmados++;
      horasPagas += Math.min(trabalhadas, horasEntre(p.inicio, p.fim));
    }
    const valorHora = Number(prof.valor_hora) || 0;
    return {
      profissional: prof,
      plantoes: seus.length,
      confirmados,
      pendentes,
      horas: Math.round(horasPagas * 100) / 100,
      valor: Math.round(horasPagas * valorHora * 100) / 100,
    };
  });
  const total = linhas.reduce((s, l) => s + l.valor, 0);
  return { linhas: linhas.filter((l) => l.plantoes > 0), total: Math.round(total * 100) / 100 };
}

/** Gera CSV (separado por ponto e vírgula, padrão do Excel em português). */
export function repasseParaCsv(resultado) {
  const cab = ['Profissional', 'Categoria', 'Registro', 'Plantões', 'Confirmados', 'Pendentes', 'Horas', 'Valor (R$)'];
  const linhas = resultado.linhas.map((l) => [
    l.profissional.nome,
    l.profissional.categoria,
    l.profissional.registro || '',
    l.plantoes,
    l.confirmados,
    l.pendentes.length,
    String(l.horas).replace('.', ','),
    l.valor.toFixed(2).replace('.', ','),
  ]);
  return [cab, ...linhas]
    .map((cols) => cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';'))
    .join('\n');
}
