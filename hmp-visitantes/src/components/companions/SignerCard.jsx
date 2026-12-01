import { useAuth } from '@/lib/AuthContext';
import { ShieldAlert, PenLine } from "lucide-react";

// Mostra quem vai assinar o documento: sempre o usuário logado.
// Se ele não puder assinar (não é assistente social ou não tem imagem de assinatura), avisa.
export default function SignerCard() {
  const { user, canSign } = useAuth();
  if (!canSign) {
    return (
      <div className="flex gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
        <span>
          {user?.role !== 'assistente_social' && user?.role !== 'admin'
            ? 'Apenas assistentes sociais podem assinar este documento.'
            : 'Sua assinatura (imagem PNG com carimbo) ainda não foi cadastrada. Peça ao administrador para adicioná-la na tela Usuários.'}
        </span>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-4 rounded-lg border border-teal-200 bg-teal-50/50 px-4 py-3">
      <div className="h-16 w-36 shrink-0 rounded bg-white border border-slate-200 flex items-center justify-center overflow-hidden">
        <img src={user.signature_url} alt="Assinatura" className="max-h-14 max-w-full object-contain" />
      </div>
      <div className="text-sm">
        <div className="text-xs text-teal-700 flex items-center gap-1"><PenLine className="h-3 w-3" /> Será assinado por</div>
        <div className="font-semibold text-slate-900">{user.name}</div>
        <div className="text-slate-500">Assistente Social{user.cress ? ` — CRESS ${user.cress}` : ''}</div>
      </div>
    </div>
  );
}
