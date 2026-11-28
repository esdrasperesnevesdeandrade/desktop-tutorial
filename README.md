# Plantão PE — Simulador Médico 3D

Simulador educativo em primeira pessoa ambientado em Unidades de Pronto Atendimento (UPAs) de Pernambuco. O jogador é um médico recém-formado que assume plantões, atende pacientes e evolui na carreira.

> **Aviso.** Jogo **fictício** e educativo. Não é produto oficial do SUS, do Ministério da Saúde nem do Governo de Pernambuco. Plantas, personagens, pacientes, documentos e valores são fictícios ou representações plausíveis. O conteúdo clínico é demonstrativo e **pendente de validação profissional**. Não use para decisões reais.

## Estado atual: versão 0.2.0 (Fases 0, 1 e 2)

| Funcionalidade | Estado |
|---|---|
| Menu principal (Novo Plantão, Configurações, Sobre, Sair) | ✅ |
| Escolha de turno (diurno/noturno) e modo (estudante/plantonista) | ✅ |
| UPA 24h Caruaru em 3D (planta fictícia, 19 ambientes, fachada, estacionamento, pátio de ambulâncias) | ✅ |
| Movimentação em primeira pessoa com colisão e gravidade | ✅ |
| 21 portas interativas (simples, duplas, automática de vidro) | ✅ |
| 39 modelos de equipamentos/mobiliário (provisórios, gerados no Blender) | ✅ |
| Monitor multiparamétrico animado, desfibrilador (ligar, carregar, choque), carro de emergência, O₂, pia, negatoscópio | ✅ |
| Itens coletáveis (estetoscópio, oxímetro, termômetro, glicosímetro, esfigmomanômetro) | ✅ |
| Sentar ao computador e usar o e-PEP (prontuário fictício, estrutura completa) | ✅ |
| Relógio do plantão, local atual, inventário (TAB), mapa (M), celular (P), pausa (ESC) | ✅ |
| Configurações gráficas Baixa/Média/Alta/Ultra, FOV, sensibilidade, volume | ✅ |
| Malha de navegação e NPCs com navegação, portas automáticas e desvio | ✅ |
| Pacientes NPC com fluxo completo: recepção → classificação de risco → espera por prioridade → consultório → alta/observação/transferência | ✅ |
| Equipe fictícia (recepção, enfermagem, vigilante, limpeza) e acompanhante | ✅ |
| Anamnese por perguntas livres (interpretador offline; IA opcional plugável) | ✅ |
| Exame físico, sinais vitais, exames com tempo simulado, hipóteses, prescrição, desfecho | ✅ |
| e-PEP integrado (fila com chamada, prontuário, exames, documentos exportáveis) | ✅ |
| 3 casos demonstrativos (asma, hipoglicemia, gastroenterite) — **PENDENTES de validação** | ✅ |
| Avaliação educacional ao final de cada atendimento | ✅ |
| Sala vermelha funcional, monitor ligado à fisiologia, mais casos | ⏳ Fase 3 |
| Carreira, economia, salvamento, mapa de PE | ⏳ Fases 4–5 |

Detalhes em [ROADMAP.md](ROADMAP.md) e [TEST_REPORT.md](TEST_REPORT.md).

## Como jogar (Windows)

1. Baixe `builds/PlantaoPE_v0.2.0_windows.zip` e extraia.
2. Execute `PlantaoPE.exe` (requer placa de vídeo com Vulkan ou Direct3D 12; em hardware antigo o Godot cai automaticamente para OpenGL).
3. Autoteste opcional (abre um plantão e fecha sozinho, código 0 = OK): `PlantaoPE.console.exe -- --autoteste`

### Como atender (Fase 2)
1. Novo Plantão → os pacientes chegam à recepção a partir de ~2 min de jogo e passam pela classificação de risco.
2. Vá a um consultório, sente ao computador (E) e, na aba **Fila de atendimento** do e-PEP, clique em **Chamar**. O painel da espera chama a senha.
3. Levante (ESC), higienize as mãos na pia (F) e pressione E no paciente para abrir o **atendimento**: converse digitando perguntas, examine, solicite exames, registre hipóteses, prescreva, reavalie e escolha o desfecho.
4. Ao finalizar, veja a **avaliação** do atendimento. Pegue estetoscópio, oxímetro, termômetro, glicosímetro e esfigmomanômetro nos consultórios e na classificação; sem eles, a enfermagem afere por você.

### Controles

| Tecla | Ação |
|---|---|
| W A S D / setas | mover |
| Mouse | olhar |
| Shift / Ctrl | correr / agachar |
| E ou clique | interagir (abrir porta, examinar, pegar, sentar) |
| F | usar equipamento (ligar, carregar, choque, higienizar mãos…) |
| TAB | inventário |
| M | mapa da unidade |
| P | celular |
| V | voz (prevista para versão futura) |
| L | lanterna |
| ESC | pausa / levantar do computador |
| F12 | captura de tela |

## Rodar a partir do código-fonte

Requisitos: [Godot 4.7.2](https://godotengine.org/download) (versão padrão, não .NET).

```bash
godot --path .
```

Abrir no editor: `godot -e --path .`

### Testes automatizados

```bash
godot --headless --path . res://tests/test_runner.tscn
```

Resultado em `tests/results/ultimo_resultado.json`. Capturas de tela: `tools/run_screenshots.sh menu`.

### Regenerar recursos

```bash
python3 tools/textures/generate_textures.py
```

```bash
python3 tools/audio/generate_sfx.py
```

```bash
python tools/blender/build_equipment.py
```

O último exige Blender 5.x como módulo Python (`pip install bpy`) ou `blender -b -P tools/blender/build_equipment.py`.

### Exportar para Windows

```bash
godot --headless --path . --export-release "Windows Desktop" builds/windows/PlantaoPE.exe
```

## Estrutura

```
.claude/skills/      skills de IA (terceiros + 7 próprias do projeto)
assets/              modelos GLB, texturas, sons, shaders (todos originais)
data/upas/           inventário de UPAs e plantas (layouts) em JSON
data/equipment/      biblioteca de equipamentos
data/clinical_cases/ casos clínicos (Fase 2)
scenes/              cenas Godot (ui, hospitals…)
scripts/             core, player, world, equipment, ui, medical, npc, economy
tests/               testes automatizados e tour de capturas
tools/               geradores (Blender/bpy, texturas, áudio)
docs/                ferramentas, pipeline de assets, capturas
builds/              versões exportadas
```

## Documentos

[CLAUDE.md](CLAUDE.md) · [ROADMAP.md](ROADMAP.md) · [GAME_DESIGN_DOCUMENT.md](GAME_DESIGN_DOCUMENT.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [ASSET_LICENSES.md](ASSET_LICENSES.md) · [CLINICAL_VALIDATION.md](CLINICAL_VALIDATION.md) · [UPA_RESEARCH.md](UPA_RESEARCH.md) · [CHANGELOG.md](CHANGELOG.md) · [TEST_REPORT.md](TEST_REPORT.md) · [docs/TOOLING.md](docs/TOOLING.md) · [docs/ASSET_PIPELINE.md](docs/ASSET_PIPELINE.md)
