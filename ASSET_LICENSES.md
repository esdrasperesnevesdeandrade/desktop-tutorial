# Licenças de recursos (assets)

Última revisão: 2026-11-28

## Resumo
Todos os recursos gráficos e sonoros até a versão 0.2.0 são **originais**, gerados por scripts deste repositório. Nenhum recurso de terceiros (modelo, textura, som, foto) foi incorporado. Nenhuma fotografia de pessoa real é usada.

## Recursos originais do projeto
| Recurso | Autor | Origem | Licença | Atribuição | Modificações |
|---|---|---|---|---|---|
| 39 modelos GLB (`assets/models/**`) — maca, cama, monitor, desfibrilador, carro de emergência, suporte de soro, cilindro de O₂, aspirador, bomba de infusão, ventilador mecânico, cadeira de rodas, estetoscópio, oxímetro, termômetro, glicosímetro, esfigmomanômetro, bandeja de intubação, raio-X, negatoscópio, mobiliário, veículos, árvore | Projeto Plantão PE | `tools/blender/build_equipment.py` (Blender 5.3 / bpy) | mesma do projeto | não exigida | provisórios nível 1 |
| 12 texturas PBR (albedo + normal) e fundo de menu | Projeto Plantão PE | `tools/textures/generate_textures.py` | mesma do projeto | não exigida | — |
| 15 efeitos sonoros e 2 ambientes | Projeto Plantão PE | `tools/audio/generate_sfx.py` (síntese) | mesma do projeto | não exigida | — |
| Personagens humanoides (pacientes, acompanhante, equipe) | Projeto Plantão PE | `scripts/npc/humanoid.gd` (primitivas do Godot + animação procedural) | mesma do projeto | não exigida | provisórios; sem pessoas reais |
| Nomes de pacientes e equipe | Projeto Plantão PE | casos clínicos e `patient_director.gd` | — | — | nomes comuns, fictícios, marcados "(fictício/a)" na equipe |
| Shader do monitor (`assets/shaders/monitor_ecg.gdshader`) | Projeto Plantão PE | código | mesma do projeto | — | forma de onda ilustrativa, não validada |
| Ícone `icon.svg` | Projeto Plantão PE | SVG escrito à mão | mesma do projeto | — | — |
| `assets/textures/ui/menu_fundo.png` | Projeto Plantão PE | captura do próprio jogo | mesma do projeto | — | — |

## Software e componentes de terceiros
| Componente | Autor | URL | Licença | Requisito |
|---|---|---|---|---|
| Godot Engine 4.7.2 (motor e templates de exportação) | Juan Linietsky, Ariel Manzur e contribuidores | https://godotengine.org | MIT | Incluir aviso de licença do Godot e de seus componentes de terceiros (`COPYRIGHT.txt` do Godot) na distribuição — incluído como `THIRD_PARTY_NOTICES.txt` no pacote Windows (gerado por `tools/godot/write_notices.gd`) |
| Fonte padrão embutida no Godot | ver `COPYRIGHT.txt` do Godot | — | conforme COPYRIGHT.txt (verificar antes da publicação) | idem |
| Blender 5.3 (`bpy`, apenas ferramenta de produção; não distribuído) | Blender Foundation | https://www.blender.org | GPL-3.0+ | Saídas (GLB) não são afetadas pela GPL |
| Skills de IA em `.claude/skills` (não distribuídas no jogo) | ver `.claude/skills/THIRD_PARTY.md` | — | MIT | manter LICENSE nas pastas |

## Repositórios pesquisados para uso futuro
Acesso bloqueado pela política de rede do ambiente de desenvolvimento em 2026-11-28 (HTTP 403 no proxy). Nenhum recurso baixado.

| Repositório | Licença típica | Observação para uso futuro |
|---|---|---|
| Poly Haven (polyhaven.com) | CC0 | texturas/HDRIs/modelos; registrar cada item |
| ambientCG (ambientcg.com) | CC0 | texturas PBR (pisos, concreto, azulejos) |
| OpenGameArt (opengameart.org) | varia (CC0, CC-BY, CC-BY-SA, GPL) | verificar item a item; evitar CC-BY-SA/GPL em assets embutidos sem análise |
| Kenney (kenney.nl) | CC0 | props e UI |
| Godot Asset Library | varia por addon | verificar LICENSE de cada addon |

Modelo de registro para novos recursos: Nome · Autor · Origem · URL · Licença · Requisitos de atribuição · Modificações · Data · Responsável pela verificação.
