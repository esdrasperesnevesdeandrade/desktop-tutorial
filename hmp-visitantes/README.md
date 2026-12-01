# HMP — Visitantes e Acompanhantes (cópia)

Cópia do sistema "HMP - VISITANTES E ACOMPANHANTES" feito no Base44.
A base (banco de dados, funções do Oracle, crachás e componentes de visitante) foi copiada do original.
As telas foram refeitas no mesmo estilo, com foco em acompanhantes e termos.

## Telas

| Tela | Rota | O que faz |
|---|---|---|
| Home | `/` | Menu, indicadores, busca e cartões dos pacientes |
| Pacientes | `/Patients` | Cadastrar, editar, dar alta, reinternar, excluir |
| Visitantes do Paciente | `/PatientVisitors?patientId=` | Cadastro de visitantes, entrada/saída, crachá, visita extra |
| Acompanhantes | `/Acompanhantes` | Entrada, troca e saída do acompanhante, etiqueta |
| Gerenciar Acompanhantes | `/GerenciarAcompanhantes` | Editar, excluir, imprimir lista, histórico (com exclusão) |
| Termo do Acompanhante | `/TermoAcompanhante` | Preencher e assinar o termo na tela |
| Termos Salvos | `/TermosSalvos` | Ver, editar, gerar/imprimir (PDF) e excluir termos |
| Declaração | `/DeclaracaoAcompanhante` | Gerar, editar, reimprimir e excluir declarações |
| Assistentes Sociais | `/AssistentesSociais` | Cadastro com assinatura (desenhada ou imagem) |
| Dashboard | `/Dashboard` | Indicadores e gráficos por período |
| Relatórios | `/Relatorios` | Visitas, acompanhantes e termos — imprimir e exportar CSV |
| Notificações | `/Notificacoes` | Alertas, verificar alertas, marcar como lida, excluir |
| Sincronização | `/SyncHistory` | Histórico do Oracle, sincronizar agora, remover duplicados |

## Banco de dados

Entidades em `base44/entities/`. Nova em relação ao original: `CompanionDeclaration` (declarações salvas).

## Funções (Oracle)

`base44/functions/` — `oraclePatients`, `syncPatients`, `removeDuplicates`.
Precisam dos segredos `ORACLE_HOST`, `ORACLE_PORT`, `ORACLE_SERVICE_NAME`, `ORACLE_USER`, `ORACLE_PASSWORD`.

## Rodar localmente

```bash
npm install
npm run dev
```

O app usa o backend do Base44: defina `VITE_BASE44_APP_ID` (e `VITE_BASE44_BACKEND_URL` se preciso) num arquivo `.env.local`.
