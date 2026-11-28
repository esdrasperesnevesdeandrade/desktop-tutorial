# Pesquisa das UPAs de Pernambuco

Data da última atualização: 2026-11-28 · Dados estruturados: `data/upas/upa_inventory.json`

## 1. Situação
**Nenhuma unidade foi verificada ainda.** As fontes oficiais indicadas estavam inacessíveis a partir do ambiente de desenvolvimento (bloqueio da política de rede, HTTP 403 no proxy de saída; o buscador de páginas também não resolveu os domínios):

| Fonte | Resultado em 2026-11-28 |
|---|---|
| https://portal.saude.pe.gov.br/upas/ | bloqueada |
| https://portal.saude.pe.gov.br/upas-oss/ | bloqueada |
| https://cartadeservicos.saude.pe.gov.br/endereco-upa/ | bloqueada |
| https://cnes.datasus.gov.br/ | bloqueada |
| https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/u/upa-24h | não consultada (domínio gov.br bloqueado) |
| IBGE (malhas municipais) | bloqueada |
| Busca na web (secundária) | sem endereços/CNES das UPAs pesquisadas |

Para destravar: liberar no ambiente os hosts `portal.saude.pe.gov.br`, `cartadeservicos.saude.pe.gov.br`, `cnes.datasus.gov.br`, `apidadosabertos.saude.gov.br`, `servicodados.ibge.gov.br` e `www.gov.br`, ou realizar a pesquisa localmente e preencher o inventário.

## 2. Fatos secundários encontrados (não usados no jogo)
- A SES-PE informou administrar diretamente **15 UPAs** (16ª em obras) e 9 UPAEs — fonte secundária: [CONASS](https://www.conass.org.br/?p=5588) (data a confirmar).
- O endereço "Rua José Marques Fontes, S/N – Indianópolis, Caruaru" que aparece em busca pertence à **UPAE Caruaru** (Unidade Pernambucana de Atenção Especializada, ambulatorial) — **não é UPA** e não entra no cadastro. Fonte: relatório anual 2025 da OSS gestora (resultado de busca; PDF não aberto).

## 3. Inventário preliminar (fornecido pelo usuário)
36 entradas, todas com `status: pendente_verificacao` e campos institucionais `null`:

- **Recife:** Imbiribeira, Ibura, Torrões, Caxangá, Nova Descoberta
- **Jaboatão dos Guararapes:** Curado, Engenho Velho, Barra de Jangada, Eduardo Campos
- **Caruaru:** Dr. Horácio Florêncio, Salgado, Boa Vista, Rendeiras
- **Olinda:** Olinda, Rio Doce
- **Ipojuca:** Municipal, Camela, Porto de Galinhas, Serrambi
- **Demais municípios (nome da unidade a confirmar):** Paulista, Igarassu, São Lourenço da Mata, Cabo de Santo Agostinho, Petrolina, Goiana, Surubim, Santa Cruz do Capibaribe, Belo Jardim, Timbaúba, Araripina, Paudalho, Bezerros, Gravatá, Bonito, Salgueiro, Trindade

Pontos de atenção na verificação: unidades municipais × estaduais; unidades que mudaram de nome; possíveis UPAEs, policlínicas ou SPAs listadas como UPA; municípios com mais de uma unidade.

## 4. Campos por unidade
Nome oficial · município · bairro · endereço · CNES · coordenadas verificadas · tipo de gestão (estadual direta / OSS / municipal) · porte/capacidade confirmada · estrutura disponível · referências fotográficas (somente fachada/inaugurações públicas, sem pacientes) · fontes · data de verificação.

## 5. Unidade jogável atual
**"UPA 24h Caruaru"** — representação **fictícia** inspirada no programa arquitetônico típico de UPA 24h porte III (`data/upas/layouts/caruaru_estadual.json`, `"ficticio": true`). Não reproduz a planta, a capacidade, a equipe, nem o endereço reais de qualquer unidade de Caruaru. Nome, letreiro e localização serão ajustados após verificação oficial.

## 6. Próximos passos
1. Liberar acesso às fontes (ou pesquisa local) e preencher o inventário unidade a unidade (skill `pernambuco-world-builder`).
2. Confirmar a unidade estadual de Caruaru que inspira a Fase 1 e registrar fotos públicas de fachada como referência de proporção (sem incorporá-las ao jogo).
3. Baixar malha municipal do IBGE e registrar a licença em ASSET_LICENSES.md (Fase 5).
