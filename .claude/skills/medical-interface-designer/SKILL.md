---
name: medical-interface-designer
description: "Projeta interfaces do Plantão PE: HUD, e-PEP (prontuário fictício), celular, mapa, menus e documentos simulados. Use ao criar telas de UI em scripts/ui, revisar legibilidade/contraste, ou gerar documentos exportáveis com a marca de simulação."
---

# Medical Interface Designer

## Regras
- Português brasileiro; termos clínicos corretos; sem siglas sem explicação no modo estudante.
- Todo documento exportável traz **"SIMULAÇÃO — SEM VALIDADE CLÍNICA"** visível; CRM fictício `SIM-0000/PE`; nenhuma assinatura, nome ou dado real.
- Sem logotipos do SUS, Ministério da Saúde ou Governo de PE.
- Tema único em `scripts/ui/ui_theme.gd` (UITheme); telas construídas em código, cenas `.tscn` mínimas.

## Procedimento
1. Defina o fluxo (o que o jogador precisa decidir nesta tela).
2. Use UITheme (cores, botões, painéis); contraste mínimo WCAG AA para texto (4,5:1).
3. Teclado e mouse: ESC fecha, foco visível, sem armadilhas de foco.
4. Capture tela pelo tour (`tests/screenshot_tour.gd`) e revise legibilidade em 1600×900 e 1280×720.

## Critérios de qualidade
- Nada de texto escuro sobre fundo escuro (bug real encontrado e corrigido no e-PEP na Fase 1).
- Informação clínica separada de informação de jogo; avisos de conteúdo pendente de validação.
