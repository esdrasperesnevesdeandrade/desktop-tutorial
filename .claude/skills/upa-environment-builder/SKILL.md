---
name: upa-environment-builder
description: "Cria ou altera a planta 3D de uma UPA do Plantão PE (salas, paredes, portas, janelas, mobiliário, iluminação, exterior) por meio dos arquivos data/upas/layouts/*.json e do construtor scripts/world/upa_builder.gd. Use ao adicionar uma nova unidade, reorganizar ambientes, posicionar equipamentos ou corrigir colisões/navegação de um prédio."
---

# UPA Environment Builder

Cada unidade é uma **planta JSON** interpretada por `UPABuilder`. Não se duplica cena por cidade: muda-se o JSON.

## Responsabilidades
- Programa arquitetônico plausível de UPA 24h brasileira (recepção, espera, classificação, consultórios, medicação, observação/sala amarela, sala vermelha, apoio, entrada de ambulâncias).
- Coerência com o porte declarado e diferença real entre unidades (não copiar o mesmo prédio para todas as cidades).
- Declarar explicitamente quando a planta é **fictícia** (`"ficticio": true` + `"aviso"`), e registrar em UPA_RESEARCH.md.

## Procedimento
1. Copie `data/upas/layouts/caruaru_estadual.json` como modelo; altere `id`, `nome_jogo`, `municipio`, `aviso`.
2. Desenhe salas como retângulos `r: [x0, z0, x1, z1]` em metros na **grade de 0,5 m** (X = leste, Z = sul). Salas não podem se sobrepor; arestas compartilhadas viram paredes internas, arestas livres viram fachada.
3. Portas: `p` no eixo da parede, `eixo` = direção da parede (`"x"` parede horizontal, `"z"` vertical), `largura` múltipla de 0,5 com bordas na grade. Tipos: `simples`, `dupla`, `automatica`, `abertura`.
4. Janelas: mesmo formato; `peitoril` opcional (banheiros ≥ 1,7 m). Sala de raio-X sem janelas.
5. Objetos: `m` (id da biblioteca), `p: [x, z]`, `y`, `r` (graus; 0 = frente do modelo para +Z/sul). Dê `id` a objetos que scripts/testes referenciam.
6. Rode `godot --headless --path . res://tests/test_runner.tscn`: o teste "construção sem avisos" acusa aberturas fora de parede e modelos ausentes.
7. Gere capturas (`tools/run_screenshots.sh`) e revise proporções, circulação (≥ 1,2 m livres; macas ≥ 2 m em corredores) e iluminação.

## Critérios de qualidade
- Nenhum aviso do construtor; teste de navegação encontra caminho entrada → sala vermelha.
- Portas abrem para dentro das salas (não para corredores) e não colidem com mobiliário.
- Placas em português, sem logotipos oficiais (SUS/Governo de PE).
- Iluminação: painéis a cada ~3,2 m; uma luz "principal" por sala para o preset Baixa.

## Referências
- Ministério da Saúde — programa UPA 24h (gov.br/saude) e RDC ANVISA 50/2002 (estrutura física de EAS) — consultar versões vigentes.
- `scripts/world/upa_builder.gd`, `scripts/world/door.gd`, `ARCHITECTURE.md`.
