# AcompanhaHMP

*Sistema desenvolvido por Esdras Peres Neves de Andrade.*

Visitantes e acompanhantes do Hospital Memorial de Pernambuco (versão local).

Sistema de visitantes e acompanhantes do Hospital Memorial de Pernambuco, rodando **no seu computador ou servidor**,
sem depender do Base44.

- **Pacientes e leitos** vêm do **Oracle do MV** (atendimentos de internação sem alta).
- **Acompanhantes** vêm da **Portaria do MV** (cadastro, troca e saída são feitos lá). O sistema associa cada acompanhante ao paciente pelo atendimento e registra sozinho a entrada, a troca e a saída no histórico.
- **Termos, declarações, assistentes sociais, visitantes, notificações e relatórios** ficam no banco local (SQLite, um arquivo em `data/hmp.db`).

## 1. Instalar

Precisa do **Node.js 22.13 ou mais novo** (recomendado: Node 24 LTS — https://nodejs.org).

```bash
npm install
```

## 2. Configurar o acesso ao banco

Copie `.env.example` para `.env` e preencha os dados do Oracle do MV:

```
ORACLE_HOST=ip-ou-nome-do-servidor
ORACLE_PORT=1521
ORACLE_SERVICE_NAME=nome-do-servico
ORACLE_USER=usuario-de-leitura
ORACLE_PASSWORD=senha
```

> Use um usuário **só de leitura** no Oracle. O sistema apenas consulta o MV, nunca grava nele.
> Se o Oracle for **11g ou mais antigo**, instale o Oracle Instant Client e preencha `ORACLE_CLIENT_LIB_DIR`.

## 3. Ajustar as consultas do MV

As consultas ficam em arquivos, para a TI/DBA ajustar sem mexer no código:

| Arquivo | O que busca | Situação |
|---|---|---|
| `server/sql/pacientes.sql` | Pacientes internados com leito, unidade, convênio e médico (tabelas `ATENDIME`, `PACIENTE`, `LEITO`, `UNID_INT`, `CONVENIO`, `PRESTADOR`) | Pronta — conferir com a TI |
| `server/sql/cirurgias.sql` | Aviso de cirurgia do atendimento (data/hora, cirurgião, CRM, porte anestésico) para o Termo de Consentimento Anestésico (tabelas `AVISO_CIRURGIA`, `CIRURGIA_AVISO`, `CIRURGIA`, `PRESTADOR_AVISO`, `PRESTADOR`, `ATI_MED`) | Pronta — conferir com a TI (se der erro, use *Sincronização > Descobrir tabelas de cirurgia*) |
| `server/sql/acompanhantes.sql` | Acompanhantes presentes cadastrados na Portaria | **Precisa ser configurada** com os nomes reais das tabelas da Portaria do seu MV |

Enquanto `acompanhantes.sql` tiver a linha `-- CONFIGURAR`, a sincronização de acompanhantes fica desligada
e as telas permitem cadastrar acompanhantes manualmente. Depois de configurada, apague essa linha:
as telas passam a mostrar os acompanhantes do MV.

Para testar a conexão e as consultas (não grava nada):

```bash
npm run testar-oracle
```

## 4. Rodar

**Uso diário (produção):**

```bash
npm run build
npm start
```

Acesse **http://localhost:3000** (ou `http://IP-DO-COMPUTADOR:3000` de outros computadores da rede).

**Desenvolvimento** (recarrega ao editar o código): `npm run dev` e acesse http://localhost:5173

A sincronização com o MV roda sozinha a cada 30 minutos (`SYNC_INTERVAL_MINUTES` no `.env`)
e também pelo botão **Sincronizar agora**.

## Correção de dados do acompanhante

Quando o MV traz dados incompletos (sem documento, telefone, parentesco, nome abreviado), a assistente social
usa **Corrigir dados** nas telas Acompanhantes ou Gerenciar Acompanhantes e informa quem fez a correção.

- A correção fica salva **neste sistema** (o MV não é alterado) e aparece o selo *Corrigido pelo Serviço Social*.
- Nas próximas sincronizações a correção é **mantida**: campos corrigidos têm prioridade, campos deixados em branco continuam vindo do MV.
- Se o MV registrar **troca** ou **saída** do acompanhante, a correção é descartada (vale só para aquela pessoa).
- O link **desfazer** volta a mostrar exatamente os dados do MV.

## Telas

| Tela | Rota | O que faz |
|---|---|---|
| Home | `/` | Indicadores e pacientes agrupados por unidade e leito, com o acompanhante |
| Pacientes | `/Patients` | Lista, edição, alta e exclusão |
| Visitantes do Paciente | `/PatientVisitors?patientId=` | Visitantes (até 3), entrada/saída, crachá, visita extra |
| Acompanhantes | `/Acompanhantes` | Acompanhante de cada leito, etiqueta e **Corrigir dados** |
| Gerenciar Acompanhantes | `/GerenciarAcompanhantes` | Lista, impressão e histórico de entradas/trocas/saídas |
| Acompanhamento | `/Acompanhamento` | Só os pacientes com troca de acompanhante autorizada (sem o motivo) |
| Autorizações de Troca | `/AutorizacoesTroca` | Serviço Social autoriza por enfermaria, leito ou paciente, com motivo obrigatório |
| Termo do Acompanhante | `/TermoAcompanhante` | Preencher e assinar o termo na tela |
| Termos Salvos | `/TermosSalvos` | Ver, editar, imprimir/PDF e excluir termos |
| Consentimento Anestésico | `/TermoAnestesico` | Termo de consentimento anestésico com dados do paciente, assinado na tela pelo paciente ou responsável; lista, imprimir e PDF |
| Usuários (admin) | `/Usuarios` | Aprovar cadastros, perfis e imagem da assinatura + carimbo |
| Dashboard | `/Dashboard` | Indicadores e gráficos |
| Relatórios | `/Relatorios` | Visitas, acompanhantes e termos — imprimir e exportar CSV |
| Notificações | `/Notificacoes` | Alertas |
| Sincronização | `/SyncHistory` | Histórico do MV, sincronizar agora, remover duplicados |

## Backup

Os dados locais ficam em `data/` (banco) e `uploads/` (imagens de assinatura). Faça cópia dessas duas pastas.

## Login, usuários e assinaturas

- Na tela de login, cada pessoa usa **Criar conta** (nome, função, CRESS, usuário e senha).
- **A primeira conta criada vira o administrador** e já entra direto. As demais ficam *aguardando aprovação*.
- O administrador abre **Usuários** (menu da Home) para aprovar ou recusar cadastros, trocar perfil e CRESS,
  definir nova senha, desativar ou excluir, e **enviar a imagem PNG da assinatura com carimbo** de cada assistente social.
- **Ao assinar termos e declarações não se escolhe a profissional**: o documento é assinado pela assistente social logada,
  com a imagem cadastrada. Quem não tem assinatura cadastrada não consegue emitir.
- O documento guarda uma cópia da assinatura do momento em que foi assinado. Trocar a imagem depois não altera termos antigos.
- Correções de dados do acompanhante ficam registradas em nome de quem está logado.

Dica para a imagem: PNG com **fundo transparente**, recortado rente à assinatura + carimbo.

Rode o sistema apenas na rede interna do hospital.
