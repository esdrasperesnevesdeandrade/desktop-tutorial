# Validação clínica — Plantão PE

## Política
1. Todo conteúdo clínico (casos, sinais vitais, achados, exames, medicamentos, protocolos, critérios de avaliação, textos educativos) é **fictício e demonstrativo** até ser revisado por profissional habilitado (médico com CRM ativo; enfermagem para conteúdos de enfermagem).
2. O motor fisiológico é um **modelo simplificado por regras**; não deve ser apresentado como clinicamente validado.
3. Cada item tem estado: `PENDENTE` → `EM_REVISAO` → `REVISADO` (com revisor, registro profissional, data, referências e versão) → `OBSOLETO` quando diretrizes mudarem.
4. Material de uso educacional ou publicação só com `REVISADO`.
5. A IA conversacional não cria nem altera conteúdo clínico; apenas lê o caso.

## Inventário de conteúdo clínico na versão 0.1.0
| Item | Local | Natureza | Estado |
|---|---|---|---|
| Valores do monitor (FC 78, SpO₂ 98, FR 16, PNI 122/78) | `scripts/equipment/monitor_multiparametrico.gd` | demonstração visual, sem paciente | PENDENTE |
| Forma de onda de ECG/pleth/respiração | `assets/shaders/monitor_ecg.gdshader` | ilustrativa | PENDENTE |
| Fluxo de manuseio do desfibrilador (ligar → carregar 200 J → choque) | `scripts/equipment/desfibrilador.gd` | treino do aparelho, sem protocolo clínico | PENDENTE |
| Conteúdo das gavetas do carro de emergência | `scripts/equipment/carro_emergencia.gd` | lista ilustrativa | PENDENTE |
| Cores de classificação de risco no e-PEP | `scripts/ui/pep_screen.gd` | legenda genérica; protocolo a definir | PENDENTE |
| Mensagem sobre higiene das mãos | `scripts/equipment/pia.gd` | educativa genérica | PENDENTE |
| Casos clínicos | `data/clinical_cases/` | ainda não criados (Fase 2) | — |
| Medicamentos | `data/medications/` | ainda não criados | — |

## Processo de revisão
1. Autor cria/edita conteúdo seguindo a skill `clinical-case-designer`.
2. Abrir issue "Revisão clínica: <id>" com o arquivo, objetivo educacional e referências.
3. Revisor registra parecer no próprio JSON (`validacao`) e neste arquivo (tabela abaixo).
4. Testes automatizados verificam coerência interna (Fase 2+).

## Registro de revisões
| Data | Item | Versão | Revisor (nome, registro) | Parecer |
|---|---|---|---|---|
| — | — | — | — | nenhuma revisão realizada até o momento |
