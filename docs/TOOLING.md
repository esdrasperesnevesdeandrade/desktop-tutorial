# Ferramentas e ambiente

## Ambiente de desenvolvimento usado na Fase 0/1 (2026-11-28)
Contêiner Linux na nuvem (4 vCPU, 15 GB RAM, sem GPU, sem Windows).

| Ferramenta | Versão | Como foi obtida | Uso |
|---|---|---|---|
| Godot | 4.7.2-stable (oficial) | release do GitHub godotengine/godot | editor headless, testes, exportação |
| Templates de exportação | 4.7.2 | `Godot_v4.7.2-stable_export_templates.tpz` | build Windows x86_64 |
| Blender | 5.3.0 como módulo Python (`bpy` do PyPI) em venv `/opt/bpyenv` | `pip install bpy` (download.blender.org bloqueado) | geração dos modelos GLB |
| Python | 3.13 + Pillow + NumPy | sistema | texturas e sons |
| Xvfb + Mesa lavapipe (Vulkan por software) | Mesa 25.2 | apt `mesa-vulkan-drivers` | capturas com o renderizador Forward+ |
| Git | sistema | — | versionamento |

Limitações: sem GPU (desempenho não medido), sem Windows (o `.exe` não foi executado; a mesma exportação em Linux passou no autoteste), sem acesso a sites governamentais e a bibliotecas de assets.

## MCP (Godot e Blender)
| Servidor | Decisão | Motivo |
|---|---|---|
| rackrot/godot-mcp (addon do editor) | não instalado | exige editor com interface aberto; o próprio README recusa Windows (plataforma-alvo); sem ganho sobre CLI no ambiente headless |
| ricky-yosh/blender-mcp | não instalado | exige Blender com interface e abre um socket que executa Python arbitrário; requer autorização explícita para uso local |
| Alternativa adotada | — | Godot por CLI (`--headless`, test_runner, tour de capturas) e Blender por `bpy` headless |

### Para usar MCP em uma máquina local (opcional)
- Godot: Linux/macOS com Godot 4.7 e GNU `timeout`; instalar o addon conforme README do godot-mcp, ativar o plugin e registrar o servidor HTTP no Claude Code.
- Blender: instalar `addon.py` do blender-mcp no Blender (Preferências → Add-ons), iniciar o servidor no painel N e registrar `server.py` (`pip install mcp`). Inspecione o código antes; ele executa comandos recebidos.

## Configurar no Windows (desenvolvedor)
1. Godot 4.7.2 (standard) e templates de exportação pelo gerenciador do editor.
2. Python 3.11+ com `pip install pillow numpy` (texturas/sons) e Blender 5.x (`blender -b -P tools/blender/build_equipment.py`).
3. `godot -e --path .` para abrir no editor; F5 executa.
