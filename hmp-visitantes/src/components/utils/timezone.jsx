// Datas e horários.
// Gravamos sempre o instante exato (ISO em UTC). Quem mostra na tela é o navegador,
// que já converte para o fuso do computador (Brasília, no hospital).
// Antes esta função "ajustava" para GMT-3 manualmente, o que deslocava o horário em
// 3h (ou 6h em computadores já configurados para Brasília). Mantemos os nomes para
// não quebrar quem usa.

export function getBrasiliaDate(date = new Date()) {
  return date instanceof Date ? new Date(date.getTime()) : new Date(date);
}

export function toBrasiliaISOString(date = new Date()) {
  return getBrasiliaDate(date).toISOString();
}

export function fromBrasiliaISOString(isoString) {
  return new Date(isoString);
}

// Mostra no horário de Brasília, independente do fuso do computador
export function formatBrasilia(iso, withTime = true) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d)) return '-';
  return d.toLocaleString('pt-BR', {
    timeZone: 'America/Recife',
    day: '2-digit', month: '2-digit', year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}
