/** Dois intervalos [inicio, fim) se sobrepõem? */
export function sobrepoe(a, b) {
  return new Date(a.inicio) < new Date(b.fim) && new Date(b.inicio) < new Date(a.fim);
}

/** Horas entre duas datas. */
export function horasEntre(inicio, fim) {
  return (new Date(fim) - new Date(inicio)) / 3600000;
}

/**
 * Procura plantões do mesmo profissional que colidem com `novo`.
 * Ignora o próprio plantão (edição) e plantões cancelados.
 */
export function conflitosDe(novo, plantoes) {
  return plantoes.filter(
    (p) =>
      p.id !== novo.id &&
      p.status !== 'cancelado' &&
      p.profissional_id === novo.profissional_id &&
      sobrepoe(p, novo),
  );
}

/** Ids de todos os plantões que estão em conflito com algum outro. */
export function idsEmConflito(plantoes) {
  const ids = new Set();
  const ativos = plantoes.filter((p) => p.status !== 'cancelado');
  for (let i = 0; i < ativos.length; i++) {
    for (let j = i + 1; j < ativos.length; j++) {
      const a = ativos[i];
      const b = ativos[j];
      if (a.profissional_id === b.profissional_id && sobrepoe(a, b)) {
        ids.add(a.id);
        ids.add(b.id);
      }
    }
  }
  return ids;
}

/** Valida um plantão antes de salvar. Devolve lista de erros (vazia = ok). */
export function validarPlantao(p, plantoes) {
  const erros = [];
  if (!p.profissional_id) erros.push('Escolha o profissional.');
  if (!p.unidade_id) erros.push('Escolha a unidade.');
  if (!p.inicio || !p.fim) erros.push('Informe início e fim.');
  else if (new Date(p.fim) <= new Date(p.inicio)) erros.push('O fim precisa ser depois do início.');
  else if (horasEntre(p.inicio, p.fim) > 24) erros.push('Um plantão não pode passar de 24 horas.');
  if (erros.length === 0 && conflitosDe(p, plantoes).length > 0) {
    erros.push('Este profissional já tem plantão nesse horário.');
  }
  return erros;
}
