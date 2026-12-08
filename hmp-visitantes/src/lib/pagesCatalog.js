// Catálogo das telas do sistema e regras de acesso.
// Usado no menu (Home), na proteção de rotas (App) e no checklist de permissões (Usuários).

// Telas que o administrador pode liberar/bloquear por usuário (o checklist mostra estas)
export const MANAGEABLE_PAGES = [
  { key: 'Patients', label: 'Pacientes' },
  { key: 'Acompanhantes', label: 'Acompanhantes' },
  { key: 'Acompanhamento', label: 'Acompanhamento (trocas autorizadas)' },
  { key: 'GerenciarAcompanhantes', label: 'Gerenciar Acompanhantes' },
  { key: 'PatientVisitors', label: 'Visitantes do Paciente' },
  { key: 'TermoAcompanhante', label: 'Termo do Acompanhante' },
  { key: 'TermosSalvos', label: 'Termos Salvos' },
  { key: 'TermoAnestesico', label: 'Consentimento Anestésico' },
  { key: 'Dashboard', label: 'Dashboard' },
  { key: 'Relatorios', label: 'Relatórios' },
  { key: 'Notificacoes', label: 'Notificações' },
  { key: 'SyncHistory', label: 'Sincronização' },
];

export const MANAGEABLE_KEYS = MANAGEABLE_PAGES.map(p => p.key);

// Telas sempre disponíveis (não entram no checklist)
const ALWAYS = ['Home'];
// Telas controladas só pelo perfil
const SOCIAL_ONLY = ['AutorizacoesTroca'];
const ADMIN_ONLY = ['Usuarios'];

// Diz se um usuário pode acessar uma tela
export function canAccessPage(user, page) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (ALWAYS.includes(page)) return true;
  if (ADMIN_ONLY.includes(page)) return false;
  if (SOCIAL_ONLY.includes(page)) return user.role === 'assistente_social';
  // allowed_pages null = sem restrição definida (libera as gerenciáveis)
  const allowed = user.allowed_pages == null ? MANAGEABLE_KEYS : user.allowed_pages;
  return allowed.includes(page);
}
