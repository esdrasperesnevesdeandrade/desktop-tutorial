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
| `scripts/medical` (Fase 2–3) | `PhysiologyEngine`, casos, exames, avaliação. Puro GDScript, testável sem cena. |
| `scripts/npc` (Fase 2) | Agentes de paciente/equipe, filas, animação. |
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

## IA conversacional (planejada, Fase 2)
`DialogueProvider` (interface) com implementações: `OfflineKeywordProvider` (padrão, sem rede), `LocalLLMProvider` (ex.: servidor local compatível com API OpenAI/Ollama), `RemoteProvider` (chave do usuário, opcional). O provedor recebe **apenas** os tópicos do caso e devolve qual tópico responder + texto reformulado; o texto final é validado contra o caso. Chaves nunca ficam no repositório.

## Persistência (planejada, Fase 4)
`user://saves/<slot>.json` com `versao_esquema` e migrações; SQLite (addon godot-sqlite, MIT) apenas se consultas relacionais forem necessárias (histórico de plantões/estatísticas).

## Preparação para Steam
Identificadores estáveis (ids de UPA, casos, conquistas), textos centralizados para tradução futura, sem dependência de rede no jogo básico, integração GodotSteam isolada em um autoload opcional (Fase 6).

## Desempenho
Atual: 1 luz Omni por painel (≈ 1 a cada 3,2 m), sem sombras exceto sol (e principais no Ultra); predefinições Baixa→Ultra controlam SSAO, SSIL, SDFGI, MSAA, escala 3D. LOD/oclusão e carregamento sob demanda de unidades nas Fases 5–6. Metas de FPS só serão declaradas após medição em hardware real.
