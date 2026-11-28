# Skills de terceiros instaladas

| Skill | Origem | Commit | Licença | Modificações |
|---|---|---|---|---|
| godot-gamedev | github.com/setcodes/gamedev-skills | 096c224 | MIT (Egor Maximov) | removido `agents/openai.yaml` |
| game-designer | github.com/setcodes/gamedev-skills | 096c224 | MIT (Egor Maximov) | removido `agents/openai.yaml` |
| blender-game-assets | github.com/setcodes/gamedev-skills | 096c224 | MIT (Egor Maximov) | removido `agents/openai.yaml` |
| godot-code-gen | github.com/alexmeckes/godot-claude-skills | 881ff9d | MIT | adicionado frontmatter YAML (name/description) e cópia da LICENSE |
| godot-scene-design | github.com/alexmeckes/godot-claude-skills | 881ff9d | MIT | idem |
| godot-shader | github.com/alexmeckes/godot-claude-skills | 881ff9d | MIT | idem |
| keyframe-coach | github.com/Guilherme-M-Mateus/keyframe-coach | 9d21312 | MIT (Guilherme Mateus) | cópia da LICENSE |

## Avaliadas e não instaladas
- **godot-live-edit / godot-interactive** (alexmeckes): exigem editor Godot aberto com plugin AI Bridge; sem GUI no ambiente de desenvolvimento. Reavaliar quando houver editor local.
- **game-dev** (MarcoPaoletta, 49 MB): foco em jogos 2D/"quick gameplay" de 3–5 fases e fluxo MCP obrigatório; conflita com o escopo de simulação. Lições úteis (z-fighting, exportação) incorporadas em game-quality-assurance.
- **godot-mcp** (rackrot): addon de editor; o próprio README recusa Windows (plataforma-alvo) e exige editor em execução. Não instalado; ver docs/TOOLING.md.
- **blender-mcp** (ricky-yosh): servidor TCP que executa código arbitrário dentro do Blender GUI; sem Blender GUI aqui. Automação feita por `bpy` headless. Requer autorização do usuário para uso local.
