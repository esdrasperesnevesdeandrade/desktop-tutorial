// Crédito exibido no canto inferior de todas as telas
export default function Credit() {
  return (
    <div className="fixed bottom-2 left-3 z-40 pointer-events-none select-none print:hidden">
      <span className="text-[10px] text-slate-400/90 bg-white/70 backdrop-blur-sm rounded px-1.5 py-0.5">
        SISTEMA desenvolvido por ESDRAS PERES NEVES DE ANDRADE
      </span>
    </div>
  );
}
