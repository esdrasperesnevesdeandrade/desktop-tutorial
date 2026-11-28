# Relatório de testes — v0.2.0 (Fase 2: Atendimento)

Data: 2026-11-28 · Godot 4.7.2-stable (oficial) · Ambiente: contêiner Linux, 4 vCPU, sem GPU (docs/TOOLING.md)

## Resumo
| Categoria | Executados | Aprovados | Reprovados | Não realizados |
|---|---|---|---|---|
| Testes automatizados (headless, motor real) | 34 | **34** | 0 | — |
| Autoteste da build exportada (Linux, mesmo pipeline da Windows) | 1 | 1 | 0 | — |
| `.exe` Windows | 0 | — | — | 1 (sem Windows; Wine falha no contêiner) |
| Revisão visual por capturas (Fase 2) | 10 capturas | 10 após correções | 4 problemas encontrados e corrigidos | — |
| Sessão manual com teclado/mouse | 0 | — | — | 1 (sem sessão interativa) |
| Revisão clínica dos casos por profissional habilitado | 0 | — | — | 3 casos PENDENTES |

Comando: `godot --headless --path . res://tests/test_runner.tscn` (filtro opcional: `-- so=médico,npc`). Resultado bruto: `tests/results/ultimo_resultado.json`. Pico de memória da suíte completa: **253 MB**.

## 1. Testes automatizados (34)
| Teste | Resultado | ms | Evidência |
|---|---|---|---|
| médico: casos clínicos válidos e PENDENTES | ✅ | 1 | casos: gastroenterite_desidratacao_leve_01, hipoglicemia_idoso_01, asma_moderada_adulto_01 |
| médico: interpretador offline de perguntas | ✅ | 3 | acurácia do interpretador offline: 38/38 (100%) |
| médico: provedor de IA opcional (formato e desligado por padrão) | ✅ | 0 |  |
| médico: fisiologia — asma | ✅ | 1 |  |
| médico: fisiologia — hipoglicemia | ✅ | 2 |  |
| médico: avaliação de atendimento ideal | ✅ | 2 | asma_moderada_adulto_01 ideal → 100 (Excelente); hipoglicemia_idoso_01 ideal → 100 (Excelente); gastroenterite_desidratacao_leve_01 ideal → 100 (Excelente) |
| médico: avaliação de atendimento inadequado | ✅ | 1 | atendimento inadequado → 3 (Precisa revisar) |
| médico: alternativas justificáveis e exames neutros | ✅ | 2 |  |
| médico: tempos e resultados de exames | ✅ | 0 |  |
| dados: planta e biblioteca válidas | ✅ | 2 | 19 salas, 22 portas, 19 janelas, 156 objetos, 39 modelos |
| cenas: todas as .tscn carregam | ✅ | 82 | 4 cenas |
| upa: construção sem avisos | ✅ | 432 | estatísticas: { "trechos_parede": 112, "malhas": 207, "caixas": 828, "salas": 19, "portas": 21, "objetos": 156, "nav_poligonos": 788, "tempo_ms": 409 } |
| upa: nenhum nó órfão após a construção | ✅ | 1 |  |
| upa: salas obrigatórias da Fase 1 | ✅ | 0 |  |
| portas: abrir e fechar | ✅ | 1663 |  |
| física: jogador não atravessa parede | ✅ | 2104 | parou em z=13.376 (face da parede em 13.075) |
| física: porta fechada bloqueia, aberta permite passar | ✅ | 4085 |  |
| física: jogador não atravessa móveis | ✅ | 1898 |  |
| movimento: caminhar até a sala vermelha | ✅ | 3201 |  |
| interação: raio detecta monitor e liga/desliga | ✅ | 83 |  |
| equipamento: máquina de estados do desfibrilador | ✅ | 2507 |  |
| equipamento: coletar estetoscópio | ✅ | 2 |  |
| computador: sentar, abrir e-PEP e levantar | ✅ | 1402 |  |
| relógio: avança e pausa | ✅ | 1519 | relógio: 08:17 (10h43 restantes) |
| navegação: caminho da entrada até a sala vermelha | ✅ | 68 | caminho com 79 pontos, 42.3 m; polígonos na malha: 788 |
| configurações: 4 predefinições gráficas | ✅ | 63 |  |
| hud: inventário, mapa e celular | ✅ | 103 |  |
| hud: rajada de avisos não trava (regressão) | ✅ | 33 |  |
| npc: fluxo do paciente até o consultório | ✅ | 24505 | fluxo completo em 14.4 s reais (escala 3×) |
| npc: fila médica por prioridade | ✅ | 69 |  |
| npc: agenda automática com 3 pacientes simultâneos | ✅ | 25061 | 3 pacientes acolhidos e classificados em 64 s reais (escala 3×) |
| atendimento: ponta a ponta pela interface (asma) | ✅ | 14568 | pontuação: 100.0 (Excelente) · revisar:  |
| e-PEP: fila, chamada e documento exportado | ✅ | 1477 |  |
| fluxo: menu → plantão → menu | ✅ | 1849 | cena carregada em 1.5 s |

## 2. Defeitos encontrados nesta fase (e corrigidos)
1. **Laço infinito no HUD (bug latente da Fase 1)** — ao surgirem mais de 4 avisos no mesmo quadro (ex.: 3 prescrições seguidas), o limite de avisos chamava `queue_free()` repetidamente no mesmo nó; a memória chegou a **13 GB** e o sistema matou o processo. Encontrado pelo teste ponta a ponta + vigia de memória; corrigido (`remove_child` antes de `queue_free`) e coberto por teste de regressão ("rajada de avisos").
2. **Ciclo de referência** entre o atendimento e o sinal de resultado de exame (vazamento de objetos ao encerrar) — conexões desfeitas ao remover pacientes.
3. **Interpretador de perguntas**: "Quando usou a bombinha pela última vez?" era entendido como início dos sintomas; dicionário ampliado e pergunta incluída no conjunto de teste.
4. **Telas de atendimento/avaliação** sem ocupar a tela inteira (abas Hipóteses/Prescrição/Desfecho escondidas), barras de nota sem preenchimento e item selecionado ilegível nas listas — corrigidos após revisão das capturas.
5. **Teste de alternativas** registrava exame em minuto posterior à prescrição (tempo fora de ordem); o motor fisiológico passou a ignorar tempos retroativos.

## 3. Revisão visual (docs/screenshots/18–27)
Espera com pacientes, recepcionistas e vigilante; classificação com enfermeira; paciente sentado diante do médico; tela de atendimento (conversa, exame físico, prescrição); avaliação; fila do e-PEP ordenada por prioridade; paciente em observação no leito com acompanhante. Capturas via Xvfb + Vulkan por software.

## 4. Limitações conhecidas (não implementado ou não verificado)
| Item | Situação |
|---|---|
| Personagens | humanoides provisórios montados com primitivas e animação procedural (sem esqueleto/rig nem malha detalhada) |
| Chegada em cadeira de rodas ou maca | não implementada (todos chegam caminhando) |
| Exame físico | por botões na tela de atendimento; pontos de interação no corpo 3D e sons de ausculta licenciados ainda não existem |
| Administração de medicamentos | registrada e executada "pela enfermagem" no local; o paciente não vai à sala de medicação |
| Voz (V) | não implementada |
| IA conversacional opcional | interface pronta e testada offline (formato de pedido/resposta); **não testada contra um servidor real** |
| Acurácia do interpretador offline | 38/38 em conjunto de perguntas escrito pelo próprio desenvolvimento — tende a superestimar; precisa de teste com jogadores reais |
| Editor interno de casos | não implementado (validador de esquema existe) |
| Conteúdo clínico | 3 casos fictícios PENDENTES de revisão; sem posologias |
| Desempenho com NPCs em GPU real | não medido |

## Histórico — v0.1.0 (Fases 0 e 1)

Data: 2026-11-28 · Godot 4.7.2-stable (oficial) · Ambiente: contêiner Linux, 4 vCPU, sem GPU (ver docs/TOOLING.md)

### Resumo
| Categoria | Executados | Aprovados | Reprovados | Não realizados |
|---|---|---|---|---|
| Testes automatizados (headless, motor real) | 19 | **19** | 0 | — |
| Autoteste da build exportada (Linux, mesmo pacote/pipeline da Windows) | 1 | 1 | 0 | — |
| Autoteste do `.exe` Windows | 0 | — | — | 1 (Wine 9.0 aborta no contêiner ao criar o prefixo, antes de carregar o jogo) |
| Revisão visual por capturas (Forward+ via Vulkan por software) | 23 capturas | 23 após correções | 5 problemas encontrados e corrigidos | — |
| Sonda de desempenho (métricas por quadro) | 12 medições | — | — | FPS em GPU real não medido |
| Sessão manual com teclado e mouse | 0 | — | — | 1 (sem tela/entrada interativa no ambiente) |

### 1. Testes automatizados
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

### 2. Build exportada
- `builds/PlantaoPE_v0.1.0_windows.zip` (51 MB; SHA-256 `c172d4b0…a9ec3cb`): `PlantaoPE.exe` (PCK embutido), `PlantaoPE.console.exe`, `THIRD_PARTY_NOTICES.txt`, `LEIA-ME.txt`.
- Build Linux do mesmo projeto/preset: `--headless -- --autoteste` → "UPA carregada em 2,0 s — salas=19 portas=21 objetos=156 avisos=0 → OK", código 0, 0 erros.
- **Não verificado:** execução do `.exe` em Windows real (nem via Wine). Próximo passo: rodar `PlantaoPE.console.exe -- --autoteste` em um PC Windows.

### 3. Revisão visual (docs/screenshots)
Gerada por `tools/run_screenshots.sh` (Xvfb + lavapipe, Forward+). Problemas encontrados e **corrigidos**:
1. Letreiro "UPA 24h" ausente — nó criado e nunca adicionado à cena (agora sobre a marquise; teste de órfãos adicionado).
2. e-PEP ilegível (texto escuro em painel escuro).
3. Placas de porta quebrando palavras ("ADMINISTRA ÇÃO").
4. Números do monitor multiparamétrico ilegíveis.
5. Sala vermelha esparsa (adicionados bancada, computador, biombo, maca de transporte, bombas de infusão).

Problemas visuais conhecidos, **não corrigidos** nesta versão: modelos provisórios (carros e árvores simplificados, sem texturas); nomes truncados no mapa em salas estreitas; sem personagens.

### 4. Desempenho
Resultado bruto: `tests/results/desempenho.json` (antes da otimização: `desempenho_antes_otimizacao.json`). Os tempos foram medidos com **renderização por software (CPU)** e **não representam** desempenho em GPU; as contagens por quadro são independentes do hardware.

| Ponto (preset Baixa) | Draw calls antes → depois | Primitivas antes → depois |
|---|---|---|
| Fachada | 1569 → 1149 (−27%) | 198 mil → 131 mil (−34%) |
| Recepção | 797 → 630 (−21%) | 105 mil → 86 mil (−18%) |
| Corredor | 1445 → 1124 (−22%) | 165 mil → 127 mil (−23%) |
| Sala vermelha | 940 → 699 (−26%) | 88 mil → 70 mil (−20%) |

Otimizações aplicadas: faixas de visibilidade por tamanho de objeto, desvanecimento de luzes por distância, 2 cascatas de sombra nos presets Baixa/Média. **Nenhuma meta de FPS é declarada**; a contagem de draw calls ainda é alta (mobiliário repetido sem MultiMesh) e será tratada na Fase 6.

### 5. Verificações não realizadas (e por quê)
| Verificação | Motivo | Como fazer |
|---|---|---|
| Jogar com teclado/mouse | sem sessão interativa | abrir o jogo e percorrer o roteiro da seção 6 |
| `.exe` no Windows | sem Windows; Wine falhou no contêiner | `PlantaoPE.console.exe -- --autoteste` |
| FPS em GPU real (meta: hardware intermediário) | sem GPU | ativar "Mostrar FPS" nas configurações e percorrer a UPA em cada preset |
| Áudio audível (mixagem, espacialização) | driver de áudio indisponível (dummy) | ouvir bipes, portas, passos, ambiente |
| Salvamento | não implementado (Fase 4) | — |
| Consistência de casos clínicos | casos ainda não existem (Fase 2) | — |

### 6. Roteiro de teste manual sugerido
1. Menu → Novo Plantão → Diurno/Estudante → Iniciar. 2. Andar até a porta automática (abre sozinha). 3. Abrir "Área de Atendimento" (E). 4. Corredor → Consultório 1: pegar estetoscópio, sentar ao computador, abrir abas do e-PEP, ESC. 5. Sala vermelha: F no desfibrilador (ligar, carregar, choque), F no monitor. 6. M (mapa), P (celular), TAB (inventário). 7. ESC → Configurações → trocar presets. 8. ESC → Voltar ao menu principal.

