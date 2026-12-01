import React from 'react';
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  LogIn,
  LogOut,
  Trash2,
  CreditCard,
  User,
  Phone,
  Heart
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

export default function VisitorRow({
  visitor,
  onCheckIn,
  onCheckOut,
  onDelete,
  onShowBadge,
  canCheckIn
}) {
  return (
    <div className="group bg-white rounded-xl border border-slate-200 hover:border-teal-200 hover:shadow-lg transition-all duration-300 overflow-hidden">
      <div className="p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className={`h-12 w-12 rounded-xl flex items-center justify-center ${
              visitor.is_checked_in
                ? "bg-teal-500 shadow-lg shadow-teal-500/30"
                : "bg-slate-100"
            }`}>
              <User className={`h-5 w-5 ${visitor.is_checked_in ? "text-white" : "text-slate-400"}`} />
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-semibold text-slate-900">{visitor.name}</h4>
                {visitor.is_checked_in && (
                  <Badge className="bg-teal-100 text-teal-700 border-0">
                    Presente
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-3 mt-1 text-sm text-slate-500">
                <span>{visitor.document}</span>
                {visitor.phone && (
                  <span className="flex items-center gap-1">
                    <Phone className="h-3 w-3" />
                    {visitor.phone}
                  </span>
                )}
                {visitor.relationship && (
                  <span className="flex items-center gap-1">
                    <Heart className="h-3 w-3" />
                    {visitor.relationship}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {visitor.is_checked_in ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onShowBadge(visitor)}
                  className="gap-1.5"
                >
                  <CreditCard className="h-4 w-4" />
                  Crachá
                </Button>
                <Button
                  size="sm"
                  onClick={() => onCheckOut(visitor)}
                  className="bg-amber-500 hover:bg-amber-600 gap-1.5"
                >
                  <LogOut className="h-4 w-4" />
                  Registrar Saída
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onDelete(visitor)}
                  className="text-red-500 hover:text-red-600 hover:bg-red-50 gap-1.5"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
                <Button
                  size="sm"
                  onClick={() => onCheckIn(visitor)}
                  disabled={!canCheckIn}
                  className="bg-teal-600 hover:bg-teal-700 gap-1.5 disabled:opacity-50"
                >
                  <LogIn className="h-4 w-4" />
                  Registrar Entrada
                </Button>
              </>
            )}
          </div>
        </div>

        {(visitor.last_check_in || visitor.last_check_out) && (
          <div className="mt-3 pt-3 border-t border-slate-100 flex gap-4 text-xs text-slate-500">
            {visitor.last_check_in && (
              <span>
                Última entrada: {format(new Date(visitor.last_check_in), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
              </span>
            )}
            {visitor.last_check_out && (
              <span>
                Última saída: {format(new Date(visitor.last_check_out), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}