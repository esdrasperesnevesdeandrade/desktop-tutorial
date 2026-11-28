---
name: hospital-equipment-builder
description: "Modela equipamentos e mobiliário hospitalar em Blender via Python (bpy) e os integra ao Godot como GLB com colisão e interação. Use ao criar/substituir modelos (maca, monitor, desfibrilador, carro de emergência…), ajustar escala, materiais PBR ou nós interativos (tela, gavetas)."
---

# Hospital Equipment Builder

## Pipeline
1. Modelo procedural em `tools/blender/build_equipment.py` usando `tools/blender/bpy_kit.py` (`box`, `cyl`, `tube`, `torus`, `caster`, materiais `M("inox")`…).
2. Exportar: `/opt/bpyenv/bin/python tools/blender/build_equipment.py <id>` (Blender 5.x como módulo `bpy`) → `assets/models/<categoria>/<id>.glb`. Relatório em `assets/models/build_report.json`.
3. Registrar em `data/equipment/equipment_library.json` (`nome`, `arquivo`, `interacao`, `descricao`, `colisao`).
4. Comportamento: `interacao` mapeia para `scripts/equipment/*.gd` (subclasses de `Interactable`).
5. Posicionar via planta JSON (skill upa-environment-builder).

## Convenções obrigatórias
- Metros, escala humana real (maca ~0,8 m de altura; carro de emergência ~1,05 m).
- Origem no centro da base; frente para **-Y no Blender** (= +Z no Godot).
- Peças referenciadas pelo código ficam como objetos separados com nome fixo: `screen`, `paddles`, `drawer_N`.
- Substituir um modelo provisório por um detalhado mantém id, origem, escala e nomes de peças → nada muda no código.
- Orçamento: props ≤ 2k faces, equipamentos principais ≤ 8k, veículos ≤ 15k (com LOD).

## Critérios de qualidade
- Abre no Godot sem erros; colisão (AABB) não impede circulação; materiais PBR coerentes (inox metálico, plástico rugoso).
- Equipamento interativo mostra prompt correto (E/F) e estado visível (tela, luz, som).
- Licença registrada em ASSET_LICENSES.md (modelos externos só CC0/CC-BY verificados).

## Referências
- Skills de terceiros: `blender-game-assets` (redução/baking, verify_glb), `keyframe-coach` (animação).
- Documentação Blender Python API e glTF 2.0 exporter.
