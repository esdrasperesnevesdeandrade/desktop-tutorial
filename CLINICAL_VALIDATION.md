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
| Caso "Crise de asma em adulta jovem" | `data/clinical_cases/respiratorio/asma_moderada_adulto_01.json` | caso fictício v1 | PENDENTE |
| Caso "Confusão e sudorese em idoso diabético" | `data/clinical_cases/metabolico/hipoglicemia_idoso_01.json` | caso fictício v1 | PENDENTE |
| Caso "Diarreia e vômitos em adulto" | `data/clinical_cases/gastrointestinal/gastroenterite_desidratacao_leve_01.json` | caso fictício v1 | PENDENTE |
| Catálogo de intervenções (sem posologias) | `data/medications/catalogo.json` | demonstrativo | PENDENTE |
| Hipóteses diagnósticas | `data/clinical_cases/_hipoteses.json` | lista demonstrativa | PENDENTE |
| Exames e tempos simulados | `data/clinical_cases/_exames.json` | demonstrativo | PENDENTE |
| Motor fisiológico v0 (regras por caso) | `scripts/medical/patient_physiology.gd` | modelo simplificado, não validado | PENDENTE |
| Critérios e pesos de avaliação | `scripts/medical/case_evaluator.gd` + bloco `avaliacao` de cada caso | educacional | PENDENTE |
| Tempos-alvo de espera por cor | `scripts/medical/medical_data.gd` (`WAIT_TARGET`) | referência do jogo, não protocolo oficial | PENDENTE |

## Pontos que o revisor deve conferir primeiro
- Coerência sinais vitais × achados × evolução × resposta às intervenções em cada caso.
- Condutas essenciais, aceitáveis, de risco e desnecessárias (blocos `avaliacao`), e as explicações educacionais.
- Hipoglicemia: via de correção conforme nível de consciência e necessidade de observação com insulina NPH.
- Asma: critérios de gravidade, reavaliação e alta.
- Gastroenterite: grau de desidratação, indicação (ou não) de antibiótico e antidiarreico.
- Referências: os casos citam diretrizes com "versão vigente a confirmar pelo revisor" — confirmar versão e ano.

## Processo de revisão
1. Autor cria/edita conteúdo seguindo a skill `clinical-case-designer`.
2. Abrir issue "Revisão clínica: <id>" com o arquivo, objetivo educacional e referências.
3. Revisor registra parecer no próprio JSON (`validacao`) e neste arquivo (tabela abaixo).
4. Testes automatizados verificam coerência interna (Fase 2+).

## Registro de revisões
| Data | Item | Versão | Revisor (nome, registro) | Parecer |
|---|---|---|---|---|
| — | — | — | — | nenhuma revisão realizada até o momento |
