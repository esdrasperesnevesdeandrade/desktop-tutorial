# Arquitetura — Plantão PE

## Visão geral

```
            ┌──────────── Autoloads ────────────┐
            │ Settings  GameState  Audio         │
            └──────┬───────────┬────────────────┘
                   │           │ sinais: minute_passed, notify, room_changed, inventory_changed
  main_menu.tscn ──┴─► loading_screen.tscn ──► upa_caruaru.tscn (upa_level.gd)
                                                   ├─ WorldEnvironment + Sol (dia/noite)
                                                   ├─ UPABuilder  ◄── data/upas/layouts/*.json
                                                   │    ├─ Navegacao (NavigationRegion3D, assada em runtime)
                                                   │    │    ├─ Colisao (StaticBody3D, caixas)
                                                   │    │    ├─ Geometria (MeshBatch: malhas por material × bloco 8 m)
                                                   │    │    └─ Mobiliario (GLB + Interactable)  ◄── data/equipment/equipment_library.json
                                                   │    ├─ Portas (Door)   ├─ Placas (Label3D)   ├─ Iluminacao   └─ Exterior
                                                   ├─ Player (CharacterBody3D, raio de interação)
                                                   └─ HUD (CanvasLayer: relógio, prompts, inventário, mapa, celular, pausa, e-PEP)
```

## Camadas e responsabilidades
| Pasta | Responsabilidade |
|---|---|
| `scripts/core` | Estado de sessão, configurações, áudio. Sem dependência de cena. |
| `scripts/world` | Construção da UPA a partir de dados; portas; materiais; nível. |
| `scripts/equipment` | Comportamentos de equipamentos (`Interactable` → subclasses). |
| `scripts/player` | Controle FPS, foco/interação, sentar no computador. |
| `scripts/ui` | Tema, HUD, menus, e-PEP, configurações. |
| `scripts/medical` | `MedicalData` (dados + validação), `DialogueResolver` (offline), `LLMTopicClassifier` (opcional), `PatientPhysiology`, `Encounter`, `CaseEvaluator`. Puro GDScript, testável sem cena. |
| `scripts/npc` | `Humanoid` (corpo/animação procedurais), `NPCAgent` (navegação, assentos), `PatientNPC`, `CompanionNPC`, `StaffNPC`, `PatientDirector` (fluxo da UPA). |
| `scripts/economy` (Fase 4) | Carteira virtual, reputação, salvamento. |

## Decisões técnicas (registro)
| # | Decisão | Motivo |
|---|---|---|
| D1 | Godot 4.7.2 estável, GDScript, Forward+ (fallback automático para Compatibilidade) | Versão estável mais recente disponível; Vulkan/D3D12 no Windows. |
| D2 | **Plantas em JSON + construtor procedural** em vez de cenas modeladas por UPA | Cada unidade com sua planta sem duplicar cenas; diffs legíveis; testável. |
| D3 | Geometria agrupada por material e bloco de 8 m (`MeshBatch`) | Poucas chamadas de desenho, culling eficiente, materiais compartilhados. |
| D4 | UVs em metros no espaço do mundo | Texturas na escala real em qualquer parede/piso. |
| D5 | Equipamentos: GLB gerado por bpy + biblioteca JSON + script de comportamento | Troca de modelo provisório por detalhado sem tocar no código. |
| D6 | Colisão de props por AABB do modelo | Simples e robusta na Fase 1; formas compostas onde necessário (árvore). |
| D7 | NavigationMesh assada em runtime a partir dos colisores estáticos (portas excluídas) | Funciona para qualquer planta; NPCs na Fase 2. |
| D8 | Input Map registrado em código (`Settings`) | Remapeamento futuro e projeto sem dependência do editor. |
| D9 | UI construída em código com `UITheme` | Consistência visual; cenas mínimas. |
| D10 | Relógio: 1 s real = 1 min de jogo (configurável) | Plantão de 12 h ≈ 12 min reais na Fase 1; ajustável quando houver pacientes. |
| D11 | Encerramento limpo (`GameState.quit_game`) liberando cena e caches estáticos | Build release travava ao sair com objetos vivos. |
| D12 | Fisiologia determinística independente da IA (Fase 3) | Requisito de segurança/consistência; testes reprodutíveis. |

## Fluxo de atendimento (Fase 2)

```
PatientDirector ── spawn ─► PatientNPC (Encounter + PatientPhysiology)
   recepção (cadastro) → classificação (Encounter.record_triage, sinais vitais) → espera por prioridade
   e-PEP "Chamar" → call_patient → consultório → HUD.open_consult → ConsultPanel
   ConsultPanel: ask (DialogueResolver/LLM) · examine · request_lab · prescribe (fisiologia) · hipóteses
   finish(dest) → Encounter.finalize → CaseEvaluator → FeedbackPanel → alta/observação/transferência
```

Decisões adicionais:
| # | Decisão | Motivo |
|---|---|---|
| D13 | Personagens provisórios procedurais (primitivas + animação por script) com API estável (`set_pose`, `set_posture`, `talk`, `set_expression`) | Sem modelos licenciados/rigados disponíveis; troca futura por GLB riggado sem mudar a lógica |
| D14 | Interpretador de perguntas offline por dicionário de tópicos; IA só classifica o tópico | Sem dependência de API paga; a IA nunca cria conteúdo clínico |
| D15 | Avaliação por critérios declarados no caso (essenciais/aceitáveis/risco/desnecessárias) | Requisito: não depender de julgamento por IA e não penalizar alternativas justificáveis |
| D16 | Tempo do atendimento corre em tempo real (relógio não pausa na tela de atendimento) | Gestão do tempo faz parte do jogo; exames têm tempos simulados |
| D17 | Medicações executadas "pela enfermagem" no local | Simplificação da Fase 2; deslocamento à sala de medicação fica para depois |

## IA conversacional (Fase 2 — implementada como opcional)
Padrão: `DialogueResolver` offline. Opcional: `LLMTopicClassifier`, configurado em `user://ia.cfg` (Ollama ou API compatível com OpenAI, local ou remota; chave lida de variável de ambiente, nunca do repositório). A IA recebe apenas a lista de tópicos e devolve o id do tópico; o texto exibido é sempre o do caso. Em erro ou tempo esgotado, volta ao offline.

## Persistência (planejada, Fase 4)
`user://saves/<slot>.json` com `versao_esquema` e migrações; SQLite (addon godot-sqlite, MIT) apenas se consultas relacionais forem necessárias (histórico de plantões/estatísticas).

## Preparação para Steam
Identificadores estáveis (ids de UPA, casos, conquistas), textos centralizados para tradução futura, sem dependência de rede no jogo básico, integração GodotSteam isolada em um autoload opcional (Fase 6).

## Desempenho
Atual: 1 luz Omni por painel (≈ 1 a cada 3,2 m), sem sombras exceto sol (e principais no Ultra); predefinições Baixa→Ultra controlam SSAO, SSIL, SDFGI, MSAA, escala 3D. LOD/oclusão e carregamento sob demanda de unidades nas Fases 5–6. Metas de FPS só serão declaradas após medição em hardware real.
