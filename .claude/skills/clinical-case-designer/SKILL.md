---
name: clinical-case-designer
description: "Cria e revisa casos clínicos fictícios do Plantão PE em data/clinical_cases (perfil oculto, sinais vitais, achados, exames, evolução, respostas a intervenções, critérios de avaliação). Use ao escrever um novo caso, mudar gravidade, ou preparar um caso para revisão médica."
---

# Clinical Case Designer

## Princípios
- Todo caso é **fictício** e nasce com `"validacao": {"status": "PENDENTE"}`. Só muda para `REVISADO` com nome/registro do revisor habilitado e data, conforme CLINICAL_VALIDATION.md.
- Casos ficam **fora do código** (JSON), versionados (`versao`), um arquivo por caso e variante de gravidade.
- A IA conversacional apenas **lê** o caso; nunca cria diagnóstico, sinal vital ou achado fora do arquivo.

## Estrutura mínima (ver data/clinical_cases/_esquema.md)
`id, titulo, categoria, gravidade, paciente_ficticio{idade, sexo, ocupacao}, queixa_principal, hda, antecedentes_pessoais, antecedentes_familiares, alergias, medicamentos, habitos, sintomas[], respostas{topico: texto}, sinais_vitais_iniciais, exame_fisico{regiao: achado}, exames{nome: {resultado, tempo_min}}, hipoteses_aceitas[], diagnostico_referencia, evolucao{estado: regras}, intervencoes{acao: efeito}, criterios_avaliacao[], referencias[], validacao`.

## Procedimento
1. Defina objetivo educacional e público (modo estudante/plantonista).
2. Escreva respostas por tópico (o paciente não revela tudo espontaneamente).
3. Ligue achados ao estado fisiológico (skill patient-simulation).
4. Critérios de avaliação: condutas essenciais, condutas aceitáveis alternativas, condutas de risco. Nunca penalizar conduta justificável só por diferir do gabarito; não recompensar exames/medicações desnecessários.
5. Cite referências (diretrizes nacionais/sociedades) com versão e data.
6. Rode a validação de esquema (teste automatizado na Fase 2) e marque PENDENTE.

## Critérios de qualidade
- Coerência interna (vitais × achados × exames × evolução).
- Linguagem do paciente natural e regional sem caricatura.
- Sem dados de pacientes reais; sem nomes de profissionais reais.
