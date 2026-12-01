// Tipo do documento do acompanhante (CPF, RG, CNH...).
export const DOC_TYPES = ['CPF', 'RG', 'CNH', 'Certidão de nascimento', 'Passaporte', 'Outro'];

// Confere os dígitos verificadores do CPF
export function isValidCpf(value) {
  const d = String(value || '').replace(/\D/g, '');
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const calc = (len) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10]);
}

// Reconhece o tipo pelo número: só o CPF dá para ter certeza
export const detectDocType = (value) => (isValidCpf(value) ? 'CPF' : '');

// Normaliza o tipo vindo do MV ("CPF", "RG", "CNH"...)
export function normalizeDocType(value) {
  const v = String(value || '').trim().toUpperCase();
  if (!v) return '';
  if (v.includes('CPF')) return 'CPF';
  if (v === 'RG' || v.includes('IDENTIDADE')) return 'RG';
  if (v.includes('CNH') || v.includes('HABILITA')) return 'CNH';
  if (v.includes('CERTID')) return 'Certidão de nascimento';
  if (v.includes('PASSAPORTE')) return 'Passaporte';
  return String(value).trim();
}

// "CPF 123.456.789-00" (ou só o número, se não houver tipo)
export const formatDoc = (type, number) => (number ? [type, number].filter(Boolean).join(' ') : '-');
