import { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';

export default function AutoSync() {
  const [lastSync, setLastSync] = useState(null);
  const [syncing, setSyncing] = useState(false);

  const performSync = async () => {
    if (syncing) return;

    setSyncing(true);
    try {
      const response = await base44.functions.invoke('syncPatients');

      if (response.data.success) {
        setLastSync(new Date());
        const { created, updated, discharged, errors } = response.data.summary;

        if (created + updated + discharged > 0) {
          toast.success(`Sincronização: ${created} novos, ${updated} atualizados, ${discharged} altas`);
        }
      } else {
        console.error('Erro na sincronização:', response.data.error);
      }
    } catch (error) {
      console.error('Erro ao sincronizar:', error);
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    // Sincronização inicial após 5 segundos
    const initialSync = setTimeout(() => {
      performSync();
    }, 5000);

    // Sincronização automática a cada 30 minutos (1800000ms)
    const interval = setInterval(() => {
      performSync();
    }, 1800000);

    return () => {
      clearTimeout(initialSync);
      clearInterval(interval);
    };
  }, []);

  // Componente invisível, apenas para lógica
  return null;
}