# ROADMAP — Plantão PE

Legenda: ✅ concluído e testado · 🟡 parcial · ⏳ planejado · ⛔ bloqueado

## Fase 0 — Preparação ✅
- ✅ Ambiente verificado; Godot 4.7.2, Blender 5.3 (bpy), Python 3.13, Xvfb, Vulkan por software (docs/TOOLING.md)
- ✅ Skills avaliadas; 7 de terceiros instaladas, 7 próprias criadas
- 🟡 MCP Godot/Blender avaliados e **não instalados** (incompatíveis com o ambiente headless / Windows; ver docs/TOOLING.md) — substituídos por automação CLI + bpy
- ✅ Projeto, Git, arquitetura (ARCHITECTURE.md)

## Fase 1 — Primeira versão jogável ✅
- ✅ UPA inspirada na UPA de Caruaru (planta fictícia plausível): fachada, recepção, espera, corredores, consultórios, medicação, sala vermelha, sala amarela, apoio
- ✅ Movimento em primeira pessoa, portas interativas, equipamentos básicos, iluminação, menu principal, relógio, pausa
- ✅ Exportação Windows
- ⏳ Teste manual em PC Windows real com GPU (não realizado — sem hardware no ambiente)

## Fase 2 — Atendimento ✅ (v0.2.0)
- ✅ Pacientes NPC com navegação; ⏳ chegada em cadeira de rodas/maca
- ✅ Recepção → classificação de risco → fila dinâmica por prioridade → chamada pelo e-PEP → consultório → desfecho
- ✅ Perguntas livres por teclado → interpretador offline por tópicos do caso; ✅ IA opcional plugável (não testada com servidor real)
- ✅ Anamnese, sinais vitais, exame físico (painel), exames com tempo simulado, e-PEP preenchível, documentos exportáveis
- ✅ 3 casos demonstrativos completos (PENDENTES de validação) + feedback ao final de cada atendimento
- ⏳ Exame físico por pontos de interação no corpo 3D e sons clínicos licenciados; editor interno de casos; paciente indo à sala de medicação

## Fase 3 — Emergências ⏳
- PhysiologyEngine determinístico + testes de transição; monitor ligado ao engine
- Exames com tempo simulado (hemograma, gasometria, ECG, RX…), prescrições simuladas
- Sala vermelha funcional (PCR, ritmos chocáveis/não chocáveis, RCP, via aérea) com conteúdo revisado

## Fase 4 — Carreira ⏳
- Celular completo (ofertas, agenda, banco, mensagens, educação, perfil), reputação, dinheiro virtual, salvamento (JSON versionado; SQLite se necessário), progressão de cargos

## Fase 5 — Expansão geográfica ⛔/⏳
- ⛔ Verificação das UPAs reais bloqueada pela rede do ambiente atual (UPA_RESEARCH.md)
- Mapa de Pernambuco (malha IBGE), viagens com transição, UPA Imbiribeira, UPA Porto de Galinhas, demais unidades

## Fase 6 — Polimento ⏳
- Modelos detalhados (substituição sem mudar ids), personagens e animações, áudio licenciado, LOD/oclusão, medições de desempenho em hardware real, preparação Steam (Steamworks via GodotSteam, conquistas, nuvem)
