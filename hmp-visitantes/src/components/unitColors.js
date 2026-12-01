// Cor de cada enfermaria/unidade. As unidades conhecidas do HMP têm cor fixa;
// unidades novas recebem uma cor da reserva (sempre a mesma para o mesmo nome).
// Obs.: as classes ficam escritas por extenso para o Tailwind incluí-las no CSS.

const PALETTE = {
  blue:    { chip: 'bg-blue-100 text-blue-800 ring-1 ring-blue-200',       solid: 'bg-blue-600 text-white',    bar: 'bg-blue-500',    borderL: 'border-l-blue-500',    text: 'text-blue-700',    soft: 'bg-blue-50' },
  emerald: { chip: 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200', solid: 'bg-emerald-600 text-white', bar: 'bg-emerald-500', borderL: 'border-l-emerald-500', text: 'text-emerald-700', soft: 'bg-emerald-50' },
  violet:  { chip: 'bg-violet-100 text-violet-800 ring-1 ring-violet-200',  solid: 'bg-violet-600 text-white',  bar: 'bg-violet-500',  borderL: 'border-l-violet-500',  text: 'text-violet-700',  soft: 'bg-violet-50' },
  amber:   { chip: 'bg-amber-100 text-amber-800 ring-1 ring-amber-200',     solid: 'bg-amber-500 text-white',   bar: 'bg-amber-400',   borderL: 'border-l-amber-400',   text: 'text-amber-700',   soft: 'bg-amber-50' },
  orange:  { chip: 'bg-orange-100 text-orange-800 ring-1 ring-orange-200',  solid: 'bg-orange-600 text-white',  bar: 'bg-orange-500',  borderL: 'border-l-orange-500',  text: 'text-orange-700',  soft: 'bg-orange-50' },
  rose:    { chip: 'bg-rose-100 text-rose-800 ring-1 ring-rose-200',        solid: 'bg-rose-600 text-white',    bar: 'bg-rose-500',    borderL: 'border-l-rose-500',    text: 'text-rose-700',    soft: 'bg-rose-50' },
  red:     { chip: 'bg-red-100 text-red-800 ring-1 ring-red-200',           solid: 'bg-red-700 text-white',     bar: 'bg-red-600',     borderL: 'border-l-red-600',     text: 'text-red-700',     soft: 'bg-red-50' },
  cyan:    { chip: 'bg-cyan-100 text-cyan-800 ring-1 ring-cyan-200',        solid: 'bg-cyan-600 text-white',    bar: 'bg-cyan-500',    borderL: 'border-l-cyan-500',    text: 'text-cyan-700',    soft: 'bg-cyan-50' },
  lime:    { chip: 'bg-lime-100 text-lime-800 ring-1 ring-lime-200',        solid: 'bg-lime-600 text-white',    bar: 'bg-lime-500',    borderL: 'border-l-lime-500',    text: 'text-lime-700',    soft: 'bg-lime-50' },
  fuchsia: { chip: 'bg-fuchsia-100 text-fuchsia-800 ring-1 ring-fuchsia-200', solid: 'bg-fuchsia-600 text-white', bar: 'bg-fuchsia-500', borderL: 'border-l-fuchsia-500', text: 'text-fuchsia-700', soft: 'bg-fuchsia-50' },
  indigo:  { chip: 'bg-indigo-100 text-indigo-800 ring-1 ring-indigo-200',  solid: 'bg-indigo-600 text-white',  bar: 'bg-indigo-500',  borderL: 'border-l-indigo-500',  text: 'text-indigo-700',  soft: 'bg-indigo-50' },
  sky:     { chip: 'bg-sky-100 text-sky-800 ring-1 ring-sky-200',           solid: 'bg-sky-600 text-white',     bar: 'bg-sky-500',     borderL: 'border-l-sky-500',     text: 'text-sky-700',     soft: 'bg-sky-50' },
  pink:    { chip: 'bg-pink-100 text-pink-800 ring-1 ring-pink-200',        solid: 'bg-pink-600 text-white',    bar: 'bg-pink-500',    borderL: 'border-l-pink-500',    text: 'text-pink-700',    soft: 'bg-pink-50' },
  slate:   { chip: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200',     solid: 'bg-slate-600 text-white',   bar: 'bg-slate-400',   borderL: 'border-l-slate-400',   text: 'text-slate-600',   soft: 'bg-slate-50' },
};

// Unidades do HMP (nomes como vêm do MV)
const FIXED = {
  'ENFERMARIA CIRURGICA 01': 'blue',
  'ENFERMARIA CLINICA': 'emerald',
  'ENFERMARIA NEUROCLINICA': 'violet',
  'ENFERMARIA SRAG': 'amber',
  'ENFERMARIA SRAG 1': 'orange',
  'ENFERMARIA SRAG 2': 'rose',
  'UTI GERAL ADULTO 01': 'red',
};

const SPARE = ['cyan', 'lime', 'fuchsia', 'indigo', 'sky', 'pink'];

const norm = (u) => String(u || '').trim().toUpperCase();

export function unitColor(unit) {
  const key = norm(unit);
  if (!key) return PALETTE.slate;
  if (FIXED[key]) return PALETTE[FIXED[key]];
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[SPARE[h % SPARE.length]];
}

// Paciente que deve aparecer nas telas: internado e de uma unidade ativa
export const isActivePatient = (p) => (p.status || 'internado') === 'internado';
