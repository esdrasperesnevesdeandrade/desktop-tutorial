# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/). Versões seguem SemVer.

## [0.2.0] — 2026-11-28 — Fase 2: Atendimento

### Adicionado
- Dados clínicos fora do código: 3 casos demonstrativos fictícios (asma moderada, hipoglicemia em idoso, gastroenterite com desidratação leve), dicionário de tópicos de anamnese, hipóteses, catálogo de intervenções (sem posologias) e exames com tempos simulados — tudo `PENDENTE` de validação.
- Motor médico (`scripts/medical`): validação de esquema dos casos, interpretador OFFLINE de perguntas livres, provedor de IA opcional (só escolhe o tópico; resposta sempre do caso), fisiologia determinística simplificada, registro do atendimento (Encounter) e avaliação por critérios pré-definidos.
- NPCs (`scripts/npc`): humanoide procedural com variação de altura, biotipo, pele, roupa e cabelo; animações de caminhada, espera, sentar, deitar, conversa, gesto, digitação e posturas clínicas; navegação com NavigationAgent3D e desvio; portas abrem sozinhas para NPCs.
- Fluxo da UPA: chegada → recepção/cadastro → classificação de risco (enfermagem, com sinais vitais) → espera por prioridade → chamada pelo e-PEP → consultório → alta, observação (leito da sala amarela) ou transferência; acompanhante para o caso do idoso; equipe fictícia (recepção, enfermagem, vigilante, limpeza) com falas contextuais; alertas da enfermagem por tempo de espera e piora.
- Tela de atendimento: conversa por texto livre (com sugestões no modo estudante), exame físico (13 ações, instrumentos do inventário ou aferição pela enfermagem), exames complementares, hipóteses, prescrição, desfecho e evolução.
- Avaliação ao final de cada atendimento: nota por categoria, decisões adequadas, decisões que merecem revisão, oportunidades de aprendizado (modo estudante), tempos, reputação.
- e-PEP integrado: fila real com botão Chamar, prontuário do paciente com evolução editável, resultados de exames, documentos exportáveis (.txt) com "SIMULAÇÃO — SEM VALIDADE CLÍNICA".
- Painel de senhas chama o paciente com a cor da classificação.
- 15 novos testes (34 no total), tour de capturas da Fase 2, autoteste de build verificando equipe e casos.

### Corrigido
- Laço infinito/estouro de memória ao exibir muitos avisos de uma vez (bug da Fase 1).
- Ciclo de referência em atendimentos; layout das telas modais; contraste de listas.

## [0.1.0] — 2026-11-28 — Fases 0 e 1

### Adicionado
- Projeto Godot 4.7.2 (Forward+, física Jolt) com autoloads `Settings`, `GameState`, `Audio`.
- Skills: 7 de terceiros (MIT) e 7 próprias do projeto em `.claude/skills`.
- Geradores originais: texturas PBR (`tools/textures`), sons (`tools/audio`), 39 modelos GLB via Blender/bpy (`tools/blender`).
- `UPABuilder`: constrói a UPA a partir de JSON (paredes com vãos, janelas com caixilhos, fachada com platibanda e faixa, forro, luminárias, placas, mobiliário, exterior, marquises, postes, vagas, malha de navegação).
- UPA 24h Caruaru (planta fictícia, 19 ambientes, 21 portas, 156 objetos).
- Jogador em primeira pessoa (andar, correr, agachar, lanterna, passos, sentar ao computador).
- Portas simples, duplas e automática de vidro com sensor.
- Equipamentos interativos: monitor multiparamétrico (shader de ECG/pleth/respiração + bipe), desfibrilador (máquina de estados), carro de emergência, cilindro de O₂, pia, bebedouro, negatoscópio, painel de senhas, computadores; itens coletáveis.
- HUD: relógio do plantão, local atual, prompts, avisos, inventário, mapa da unidade, celular, pausa, configurações, e-PEP fictício com marca "SIMULAÇÃO — SEM VALIDADE CLÍNICA".
- Menu principal, tela de deslocamento/carregamento, turnos diurno/noturno, modos estudante/plantonista.
- 19 testes automatizados, tour de capturas, sonda de desempenho, autoteste de build (`-- --autoteste`).
- Exportação Windows empacotada com avisos de licença do Godot.
- Documentação: README, CLAUDE, ROADMAP, GDD, ARCHITECTURE, ASSET_LICENSES, CLINICAL_VALIDATION, UPA_RESEARCH, TEST_REPORT, docs/.

### Corrigido (encontrado nos testes/capturas)
- Janela da administração declarada no eixo errado (aviso do construtor).
- Letreiro da fachada criado e nunca adicionado à cena (nó órfão) — agora sobre a marquise; teste de regressão de nós órfãos.
- e-PEP com texto escuro sobre painel escuro.
- Placas de porta quebrando palavras; números do monitor ilegíveis.
- Build release falhando ao sair com objetos vivos → encerramento limpo.
- Avisos de tamanho de célula da navegação.
