---
name: patient-simulation
description: "Projeta e implementa o motor fisiológico determinístico e o comportamento dos pacientes NPC (estados, transições, respostas a intervenções, diálogo restrito ao caso). Use ao mexer em scripts/medical, em máquinas de estado do paciente, no monitor multiparamétrico ou na IA conversacional opcional."
---

# Patient Simulation

## Arquitetura (alvo das Fases 2–3)
- `PhysiologyEngine` (scripts/medical): estado numérico (FC, PA, SpO2, FR, temperatura, glicemia, consciência, dor, perfusão, ritmo) atualizado por **regras determinísticas** e máquina de estados por caso. Independente da IA.
- `PatientAgent` (scripts/npc): navegação (NavigationAgent3D), animações, fila e prioridade.
- `DialogueResolver`: interpreta a pergunta → tópico do caso → resposta do JSON. Offline por palavras-chave/sinônimos; provedores de LLM (locais ou remotos) são **opcionais** e só reformulam texto já presente no caso.
- Monitor (`scripts/equipment/monitor_multiparametrico.gd`) lê do engine; hoje usa valores demonstrativos.

## Regras invioláveis
- A IA não altera parâmetros fisiológicos nem inventa achados/diagnósticos.
- Modelos simplificados não são apresentados como clinicamente validados.
- Cada transição tem teste automatizado (entrada, tempo, intervenção → saída esperada).

## Procedimento
1. Modelar estados e transições do caso em JSON.
2. Implementar regra no engine com passo fixo (ex.: 1 min de jogo) e semente controlada.
3. Escrever testes de consistência (limites fisiológicos, monotonicidade esperada, efeitos de intervenção).
4. Ligar ao monitor e ao exame físico.

## Critérios de qualidade
- Reprodutível (mesma semente → mesma evolução), sem dependência de API paga.
- Valores sempre dentro de faixas físicas possíveis; alarmes coerentes.
