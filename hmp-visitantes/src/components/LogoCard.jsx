import { useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Image as ImageIcon, Upload, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { loadHospitalLogo } from "./companions/companionPrint";
import HMP_LOGO from "@/assets/logo-hmp.png";

// Logo do hospital que aparece no cabeçalho dos termos. Só administrador.
export default function LogoCard() {
  const queryClient = useQueryClient();
  const fileRef = useRef(null);
  const { data: cfg } = useQuery({ queryKey: ['app-config'], queryFn: () => fetch('/api/config').then(r => r.json()) });
  const logo = cfg?.hospitalLogo;

  const up = useMutation({
    mutationFn: (file) => base44.settings.uploadLogo(file),
    onSuccess: (r) => { loadHospitalLogo(r?.hospitalLogo || ''); queryClient.invalidateQueries({ queryKey: ['app-config'] }); toast.success('Logo atualizado'); },
    onError: (e) => toast.error(e.message),
  });
  const rm = useMutation({
    mutationFn: () => base44.settings.removeLogo(),
    onSuccess: () => { loadHospitalLogo(''); queryClient.invalidateQueries({ queryKey: ['app-config'] }); toast.success('Logo removido'); },
  });

  const onFile = (f) => {
    if (!f) return;
    if (!['image/png', 'image/jpeg', 'image/svg+xml'].includes(f.type)) return toast.error('Envie PNG, JPG ou SVG');
    up.mutate(f);
  };

  return (
    <Card className="p-5 border-0 shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-slate-900 flex items-center gap-2"><ImageIcon className="h-4 w-4" /> Logo do hospital</h3>
          <p className="text-sm text-slate-500">Aparece no cabeçalho dos termos impressos e em PDF. Já vem com o logo do HMP; envie outro só se quiser trocar.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="h-14 w-24 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden">
            <img src={logo || HMP_LOGO} alt="Logo" className="max-h-12 max-w-full object-contain" />
          </div>
          <input type="file" accept="image/png,image/jpeg,image/svg+xml" className="hidden" ref={fileRef} onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
          <Button size="sm" variant="outline" className="gap-1.5" disabled={up.isPending} onClick={() => fileRef.current?.click()}>
            {up.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} {logo ? 'Trocar' : 'Enviar'}
          </Button>
          {logo && <Button size="sm" variant="ghost" className="text-red-600" onClick={() => rm.mutate()}><Trash2 className="h-4 w-4" /></Button>}
        </div>
      </div>
    </Card>
  );
}
