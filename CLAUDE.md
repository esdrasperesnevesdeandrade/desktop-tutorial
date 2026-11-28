# CLAUDE.md — Plantão PE

Instruções para agentes de IA que trabalham neste repositório.

## Projeto
Simulador médico 3D em primeira pessoa (Godot 4.7.2, GDScript), idioma **pt-BR**, plataforma-alvo Windows, arquitetura preparada para Steam. Ambientado em UPAs de Pernambuco. Ver README.md e ROADMAP.md para o estado atual.

## Comandos
- Importar: `godot --headless --path . --import`
- Testes (obrigatório antes de commit): `godot --headless --path . res://tests/test_runner.tscn` — código de saída 1 em falha.
- Capturas: `tools/run_screenshots.sh menu` (e `noite`). Sem GPU usa Xvfb + lavapipe.
- Autoteste de build: `PlantaoPE -- --autoteste`
- Exportar: `godot --headless --path . --export-release "Windows Desktop" builds/windows/PlantaoPE.exe`
- Modelos: `python tools/blender/build_equipment.py [id]` (bpy 5.x). Texturas/sons: `tools/textures`, `tools/audio`.
- **Atenção:** `godot --check-only --script` não carrega autoloads e acusa erros falsos ("Identifier not found: GameState"). Use o test_runner.

## Regras invioláveis
1. **Não inventar dados institucionais.** UPAs reais só com fonte oficial + data (data/upas/upa_inventory.json, UPA_RESEARCH.md). UPA ≠ UPAE ≠ UBS ≠ hospital.
2. **Conteúdo clínico** é fictício e nasce `PENDENTE` de validação (CLINICAL_VALIDATION.md). A IA conversacional nunca altera fisiologia nem cria achados fora do caso.
3. Documentos do jogo trazem **"SIMULAÇÃO — SEM VALIDADE CLÍNICA"**; CRM fictício `SIM-0000/PE`; nenhum dado, nome, foto ou assinatura real.
4. Sem logotipos/identidade do SUS, Ministério da Saúde ou Governo de PE; não apresentar o jogo como oficial.
5. Recursos externos só com licença verificada e registrada em ASSET_LICENSES.md. Nada pirateado.
6. Não declarar funcionalidade concluída sem teste/captura; registrar em TEST_REPORT.md o que **não** foi testado.
7. Não exigir API paga: tudo funciona offline; provedores de IA são opcionais.

## Convenções
- Mundo: X = leste, Z = sul, Y = altura, metros; grade de planta 0,5 m. Frente dos modelos = +Z.
- Camadas de física: 1 mundo, 2 jogador, 3 portas, 4 interativos, 5 áreas, 6 NPCs.
- Plantas de UPA em JSON (`data/upas/layouts`), construídas por `UPABuilder`; não duplicar cenas por cidade.
- Equipamentos: biblioteca `data/equipment/equipment_library.json` + comportamento em `scripts/equipment/` (subclasses de `Interactable`, E = `interact`, F = `use`).
- UI construída em código com `UITheme`; `.tscn` mínimas.
- GDScript tipado; nomes de arquivos em snake_case; textos ao jogador em pt-BR.
- Commits pequenos e descritivos em português; atualizar CHANGELOG.md.

## Skills
Próprias: `upa-environment-builder`, `hospital-equipment-builder`, `clinical-case-designer`, `patient-simulation`, `medical-interface-designer`, `pernambuco-world-builder`, `game-quality-assurance`.
Terceiros (MIT): `godot-gamedev`, `game-designer`, `blender-game-assets`, `godot-code-gen`, `godot-scene-design`, `godot-shader`, `keyframe-coach` — ver `.claude/skills/THIRD_PARTY.md`.
