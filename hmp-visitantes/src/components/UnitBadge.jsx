import { unitColor } from './unitColors';

// Etiqueta colorida com o nome da unidade/enfermaria
export default function UnitBadge({ unit, className = '' }) {
  const c = unitColor(unit);
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${c.chip} ${className}`}>
      <span className={`h-2 w-2 rounded-full ${c.bar}`} />
      {unit || 'Sem unidade'}
    </span>
  );
}
