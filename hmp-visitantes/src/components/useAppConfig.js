import { useQuery } from '@tanstack/react-query';

// Configuração do servidor local: de onde vêm os acompanhantes ('mv' = Portaria do MV, 'local' = cadastro no sistema)
export function useAppConfig() {
  const { data } = useQuery({
    queryKey: ['app-config'],
    queryFn: () => fetch('/api/config').then(r => r.json()),
    staleTime: 60_000,
  });
  return data || { companionsSource: 'local', oracleConfigured: false };
}
