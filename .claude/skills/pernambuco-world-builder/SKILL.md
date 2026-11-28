---
name: pernambuco-world-builder
description: "Pesquisa, verifica e cadastra as UPAs reais de Pernambuco e constrói o mapa estadual, viagens e eventos regionais fictícios. Use ao atualizar data/upas/upa_inventory.json, UPA_RESEARCH.md, o mapa (Fase 5) ou eventos culturais (São João, Carnaval…)."
---

# Pernambuco World Builder

## Regras de verificação
- Fontes primárias: portal.saude.pe.gov.br (UPAs e UPAs-OSS), cartadeservicos.saude.pe.gov.br, CNES/DATASUS, gov.br/saude, prefeituras.
- Um campo só sai de `null` com fonte citada + data. Coordenadas só com `coordenadas_verificadas: true`.
- **UPA ≠ UPAE ≠ UBS ≠ hospital.** UPAE (Unidade Pernambucana de Atenção Especializada) não entra no cadastro de UPAs.
- Diferenciar no jogo: dado confirmado × característica fictícia (planta, capacidade jogável, eventos).
- Eventos regionais são mecânicas fictícias; nunca apresentá-los como ocorrências reais das unidades.

## Procedimento
1. Para cada unidade do inventário: confirmar existência e classificação; preencher nome oficial, endereço, CNES, gestão, porte.
2. Registrar fonte e data em `fontes[]` e `data_verificacao`; mudar `status` para `verificada` ou `descartada`.
3. Malha municipal: IBGE (malhas territoriais) — registrar licença/atribuição em ASSET_LICENSES.md.
4. Atualizar UPA_RESEARCH.md (tabela-resumo e pendências).

## Critérios de qualidade
- Zero dado institucional sem fonte; inventário passa no teste de esquema.
