// Função para obter data/hora no fuso de Brasília (GMT-3)
export function getBrasiliaDate(date = new Date()) {
  const utcDate = date instanceof Date ? date : new Date(date);
  // Converter para horário de Brasília (UTC-3)
  const brasiliaOffset = -3 * 60; // -3 horas em minutos
  const localOffset = utcDate.getTimezoneOffset(); // offset local em minutos
  const diff = brasiliaOffset - localOffset;

  return new Date(utcDate.getTime() + diff * 60 * 1000);
}

// Formatar data para ISO string no horário de Brasília
export function toBrasiliaISOString(date = new Date()) {
  const brasiliaDate = getBrasiliaDate(date);
  return brasiliaDate.toISOString();
}

// Converter ISO string para data no horário de Brasília
export function fromBrasiliaISOString(isoString) {
  const utcDate = new Date(isoString);
  return getBrasiliaDate(utcDate);
}