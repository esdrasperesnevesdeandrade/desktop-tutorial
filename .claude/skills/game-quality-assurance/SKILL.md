---
name: game-quality-assurance
description: "Executa e amplia a verificação do Plantão PE: testes headless, capturas de tela, medição de desempenho, exportação Windows e relatório TEST_REPORT.md. Use antes de declarar qualquer funcionalidade concluída ou ao preparar uma entrega."
---

# Game Quality Assurance

## Comandos
- Importação: `godot --headless --path . --import`
- Testes: `godot --headless --path . res://tests/test_runner.tscn` → `tests/results/ultimo_resultado.json` (código de saída 1 em falha).
- Capturas: `tools/run_screenshots.sh menu` e `tools/run_screenshots.sh noite` (Xvfb + Vulkan lavapipe quando não há GPU).
- Exportação: `godot --headless --path . --export-release "Windows Desktop" builds/windows/PlantaoPE.exe`.

## Regras
- Uma funcionalidade só é "concluída" com evidência: teste automatizado aprovado **e/ou** captura revisada **e/ou** sessão manual descrita.
- Separar no relatório: executados, aprovados, reprovados, **não realizados** (com motivo).
- Desempenho: medir em hardware real antes de afirmar metas de FPS; renderização por software (lavapipe) não serve como métrica de desempenho.
- `--check-only` não carrega autoloads: use o test_runner para validar compilação real.

## Checklist por entrega
Erros de GDScript · carregamento de cenas · colisões · portas · movimentação · navegação · interações · UI · salvamento (Fase 4) · consistência dos casos (Fase 2+) · desempenho · exportação.
