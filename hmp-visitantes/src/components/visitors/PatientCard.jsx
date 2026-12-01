import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { User, MapPin, Users, ChevronRight, UserCheck } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { unitColor } from "@/components/unitColors";
import SwapAlert, { hasPendingSwap } from "@/components/companions/SwapAlert";

export default function PatientCard({ patient, visitors = [] }) {
  const navigate = useNavigate();
  const patientVisitors = visitors.filter(v => String(v.patient_id) === String(patient.id));
  const activeVisitors = patientVisitors.filter(v => v.is_checked_in);
  const hasActiveVisitor = activeVisitors.length > 0;
  const color = unitColor(patient.unit);
  const swap = hasPendingSwap(patient);

  const handleClick = () => {
    navigate(createPageUrl(`TermoAcompanhante?patientId=${patient.id}`));
  };

  return (
    <Card
      onClick={handleClick}
      className={`group hover:shadow-xl transition-all duration-300 overflow-hidden border-0 border-l-[6px] ${color.borderL} shadow-md cursor-pointer ${swap ? 'ring-2 ring-amber-400' : ''}`}
    >
      <div className="p-5">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className={`h-12 w-12 rounded-xl ${color.solid} flex items-center justify-center shadow-lg`}>
              <User className="h-6 w-6 text-white" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 text-lg">{patient.name}</h3>
              <div className="flex items-center gap-1 text-slate-500 text-sm">
                <MapPin className="h-3.5 w-3.5" />
                <span>Leito <b className="text-slate-700">{patient.room}</b> • <span className={color.text}>{patient.unit}</span></span>
              </div>
            </div>
          </div>
          <Badge
            variant="secondary"
            className={hasActiveVisitor
              ? "bg-amber-100 text-amber-700 border-amber-200"
              : "bg-slate-100 text-slate-600"
            }
          >
            {hasActiveVisitor ? "Visitante presente" : "Livre"}
          </Badge>
        </div>

        {patient.companion_swapped_at && <div className="mb-3"><SwapAlert patient={patient} /></div>}

        <div className={`mb-3 flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${patient.has_companion ? 'bg-blue-50 text-blue-800' : 'bg-slate-50 text-slate-400'}`}>
          <UserCheck className="h-4 w-4 shrink-0" />
          {patient.has_companion ? (
            <span className="truncate">
              Acompanhante: <strong>{patient.companion_name}</strong>
              {patient.companion_relationship && ` (${patient.companion_relationship})`}
            </span>
          ) : (
            <span>Sem acompanhante</span>
          )}
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <Users className="h-4 w-4" />
            <span>
              <strong className="text-slate-900">{patientVisitors.length}</strong>/3 visitantes cadastrados
            </span>
          </div>

          <div className="flex items-center text-teal-600 gap-1">
            <span className="text-sm font-medium">Gerar termo</span>
            <ChevronRight className="h-4 w-4" />
          </div>
        </div>
      </div>

      {patientVisitors.length > 0 && (
        <div className="bg-slate-50 px-5 py-3 border-t border-slate-100">
          <div className="flex gap-2 flex-wrap">
            {patientVisitors.map(visitor => (
              <span
                key={visitor.id}
                className={`text-xs px-2.5 py-1 rounded-full ${
                  visitor.is_checked_in
                    ? "bg-teal-100 text-teal-700 ring-1 ring-teal-200"
                    : "bg-white text-slate-600 ring-1 ring-slate-200"
                }`}
              >
                {visitor.name.split(' ')[0]}
                {visitor.is_checked_in && " • Presente"}
              </span>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}