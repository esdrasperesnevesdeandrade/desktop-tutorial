# Pipeline de recursos

## Níveis de qualidade dos modelos
| Nível | Descrição | Estado |
|---|---|---|
| 1 — provisório | primitivas com bevel, materiais PBR sólidos, escala correta, peças nomeadas | **todos os 39 modelos atuais** |
| 2 — detalhado | modelagem dedicada (Blender), UV + texturas, 2–8k faces, LOD | Fase 6 |
| 3 — herói | equipamentos próximos da câmera (monitor, desfibrilador, maca) com detalhes e decalques | Fase 6 |

## Substituição sem quebrar o jogo
Mantenha: **id** (nome do arquivo), **origem** (centro da base), **frente** (-Y Blender / +Z Godot), **escala**, **nomes das peças** (`screen`, `paddles`…). Exporte para o mesmo caminho em `assets/models/<categoria>/<id>.glb`. A biblioteca JSON e os scripts não mudam.

## Passo a passo
1. Edite/adicione a função do modelo em `tools/blender/build_equipment.py` (ou modele à mão e exporte GLB com +Y up).
2. `python tools/blender/build_equipment.py <id>`
3. Registre em `data/equipment/equipment_library.json`.
4. Posicione na planta (`data/upas/layouts/*.json`).
5. `godot --headless --path . --import` e rode os testes; gere capturas.
6. Registre licença em `ASSET_LICENSES.md` se houver qualquer parte de terceiros.

## Texturas
`tools/textures/generate_textures.py` gera albedo + normal tileáveis (1024²). Escala real definida em `scripts/world/materials.gd` (metros por repetição). Para substituir por texturas CC0 (ex.: ambientCG), mantenha os nomes `<id>_albedo.png` / `<id>_normal.png` e ajuste a escala.

## Áudio
`tools/audio/generate_sfx.py` sintetiza WAV 44,1 kHz mono. Sons clínicos reais (ausculta etc.) só de fontes licenciadas e revisadas (Fase 2–3).
