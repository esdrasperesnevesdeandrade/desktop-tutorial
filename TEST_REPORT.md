# Relatório de testes — v0.1.0 (Fases 0 e 1)

Data: 2026-11-28 · Godot 4.7.2-stable (oficial) · Ambiente: contêiner Linux, 4 vCPU, sem GPU (ver docs/TOOLING.md)

## Resumo
| Categoria | Executados | Aprovados | Reprovados | Não realizados |
|---|---|---|---|---|
| Testes automatizados (headless, motor real) | 19 | **19** | 0 | — |
| Autoteste da build exportada (Linux, mesmo pacote/pipeline da Windows) | 1 | 1 | 0 | — |
| Autoteste do `.exe` Windows | 0 | — | — | 1 (Wine 9.0 aborta no contêiner ao criar o prefixo, antes de carregar o jogo) |
| Revisão visual por capturas (Forward+ via Vulkan por software) | 23 capturas | 23 após correções | 5 problemas encontrados e corrigidos | — |
| Sonda de desempenho (métricas por quadro) | 12 medições | — | — | FPS em GPU real não medido |
| Sessão manual com teclado e mouse | 0 | — | — | 1 (sem tela/entrada interativa no ambiente) |

## 1. Testes automatizados
Comando: `godot --headless --path . res://tests/test_runner.tscn` · Resultado bruto: `tests/results/ultimo_resultado.json`

| Teste | Resultado | Evidência |
|---|---|---|
| dados: planta e biblioteca válidas | ✅ | 19 salas, 22 portas, 19 janelas, 156 objetos, 39 modelos; salas sem sobreposição; todo modelo existe |
| cenas: todas as .tscn carregam | ✅ | 4 cenas + menu instanciado com botão Novo Plantão |
| upa: construção sem avisos | ✅ | 112 trechos de parede, 207 malhas agrupadas, 828 caixas, 704 polígonos de navegação, 350 ms |
| upa: nenhum nó órfão | ✅ | regressão do bug do letreiro |
| upa: salas obrigatórias da Fase 1 | ✅ | espera, corredor, classificação, consultório, medicação, sala vermelha, sala amarela |
| portas: abrir e fechar | ✅ | folha gira > 80° e volta a 0° |
| física: jogador não atravessa parede | ✅ | parou em z = 13,376 (face da parede em 13,075 + raio 0,3) |
| física: porta fechada bloqueia / aberta permite passar | ✅ | entra no Consultório 1 só com a porta aberta; estado da sala atualizado |
| física: jogador não atravessa móveis | ✅ | bloqueado pelo balcão da recepção |
| movimento: caminhar até a sala vermelha | ✅ | entrada pela porta dupla |
| interação: raio detecta monitor e liga/desliga | ✅ | foco correto; F alterna |
| equipamento: desfibrilador | ✅ | DESLIGADO → LIGADO → CARREGANDO → PRONTO → choque → LIGADO → E desliga |
| equipamento: coletar estetoscópio | ✅ | vai para o inventário e some da mesa |
| computador: sentar, e-PEP, levantar | ✅ | e-PEP visível; jogador liberado ao levantar |
| relógio: avança e pausa | ✅ | 60× → ~60 min/s; pausado não avança |
| navegação: entrada → sala vermelha | ✅ | caminho de 47,4 m com 76 pontos |
| configurações: 4 predefinições | ✅ | SSAO/SDFGI coerentes por preset |
| hud: inventário, mapa, celular, pausa | ✅ | abrem/fecham; ESC pausa e despausa |
| fluxo: menu → plantão (noturno) → menu | ✅ | cena carregada em 1,5 s; relógio inicia 19:00 |

## 2. Build exportada
- `builds/PlantaoPE_v0.1.0_windows.zip` (51 MB; SHA-256 `c172d4b0…a9ec3cb`): `PlantaoPE.exe` (PCK embutido), `PlantaoPE.console.exe`, `THIRD_PARTY_NOTICES.txt`, `LEIA-ME.txt`.
- Build Linux do mesmo projeto/preset: `--headless -- --autoteste` → "UPA carregada em 2,0 s — salas=19 portas=21 objetos=156 avisos=0 → OK", código 0, 0 erros.
- **Não verificado:** execução do `.exe` em Windows real (nem via Wine). Próximo passo: rodar `PlantaoPE.console.exe -- --autoteste` em um PC Windows.

## 3. Revisão visual (docs/screenshots)
Gerada por `tools/run_screenshots.sh` (Xvfb + lavapipe, Forward+). Problemas encontrados e **corrigidos**:
1. Letreiro "UPA 24h" ausente — nó criado e nunca adicionado à cena (agora sobre a marquise; teste de órfãos adicionado).
2. e-PEP ilegível (texto escuro em painel escuro).
3. Placas de porta quebrando palavras ("ADMINISTRA ÇÃO").
4. Números do monitor multiparamétrico ilegíveis.
5. Sala vermelha esparsa (adicionados bancada, computador, biombo, maca de transporte, bombas de infusão).

Problemas visuais conhecidos, **não corrigidos** nesta versão: modelos provisórios (carros e árvores simplificados, sem texturas); nomes truncados no mapa em salas estreitas; sem personagens.

## 4. Desempenho
Resultado bruto: `tests/results/desempenho.json` (antes da otimização: `desempenho_antes_otimizacao.json`). Os tempos foram medidos com **renderização por software (CPU)** e **não representam** desempenho em GPU; as contagens por quadro são independentes do hardware.

| Ponto (preset Baixa) | Draw calls antes → depois | Primitivas antes → depois |
|---|---|---|
| Fachada | 1569 → 1149 (−27%) | 198 mil → 131 mil (−34%) |
| Recepção | 797 → 630 (−21%) | 105 mil → 86 mil (−18%) |
| Corredor | 1445 → 1124 (−22%) | 165 mil → 127 mil (−23%) |
| Sala vermelha | 940 → 699 (−26%) | 88 mil → 70 mil (−20%) |

Otimizações aplicadas: faixas de visibilidade por tamanho de objeto, desvanecimento de luzes por distância, 2 cascatas de sombra nos presets Baixa/Média. **Nenhuma meta de FPS é declarada**; a contagem de draw calls ainda é alta (mobiliário repetido sem MultiMesh) e será tratada na Fase 6.

## 5. Verificações não realizadas (e por quê)
| Verificação | Motivo | Como fazer |
|---|---|---|
| Jogar com teclado/mouse | sem sessão interativa | abrir o jogo e percorrer o roteiro da seção 6 |
| `.exe` no Windows | sem Windows; Wine falhou no contêiner | `PlantaoPE.console.exe -- --autoteste` |
| FPS em GPU real (meta: hardware intermediário) | sem GPU | ativar "Mostrar FPS" nas configurações e percorrer a UPA em cada preset |
| Áudio audível (mixagem, espacialização) | driver de áudio indisponível (dummy) | ouvir bipes, portas, passos, ambiente |
| Salvamento | não implementado (Fase 4) | — |
| Consistência de casos clínicos | casos ainda não existem (Fase 2) | — |

## 6. Roteiro de teste manual sugerido
1. Menu → Novo Plantão → Diurno/Estudante → Iniciar. 2. Andar até a porta automática (abre sozinha). 3. Abrir "Área de Atendimento" (E). 4. Corredor → Consultório 1: pegar estetoscópio, sentar ao computador, abrir abas do e-PEP, ESC. 5. Sala vermelha: F no desfibrilador (ligar, carregar, choque), F no monitor. 6. M (mapa), P (celular), TAB (inventário). 7. ESC → Configurações → trocar presets. 8. ESC → Voltar ao menu principal.
