# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/). Versões seguem SemVer.

## [0.1.0] — 2026-11-28 — Fases 0 e 1

### Adicionado
- Projeto Godot 4.7.2 (Forward+, física Jolt) com autoloads `Settings`, `GameState`, `Audio`.
- Skills: 7 de terceiros (MIT) e 7 próprias do projeto em `.claude/skills`.
- Geradores originais: texturas PBR (`tools/textures`), sons (`tools/audio`), 39 modelos GLB via Blender/bpy (`tools/blender`).
- `UPABuilder`: constrói a UPA a partir de JSON (paredes com vãos, janelas com caixilhos, fachada com platibanda e faixa, forro, luminárias, placas, mobiliário, exterior, marquises, postes, vagas, malha de navegação).
- UPA 24h Caruaru (planta fictícia, 19 ambientes, 21 portas, 156 objetos).
- Jogador em primeira pessoa (andar, correr, agachar, lanterna, passos, sentar ao computador).
- Portas simples, duplas e automática de vidro com sensor.
- Equipamentos interativos: monitor multiparamétrico (shader de ECG/pleth/respiração + bipe), desfibrilador (máquina de estados), carro de emergência, cilindro de O₂, pia, bebedouro, negatoscópio, painel de senhas, computadores; itens coletáveis.
- HUD: relógio do plantão, local atual, prompts, avisos, inventário, mapa da unidade, celular, pausa, configurações, e-PEP fictício com marca "SIMULAÇÃO — SEM VALIDADE CLÍNICA".
- Menu principal, tela de deslocamento/carregamento, turnos diurno/noturno, modos estudante/plantonista.
- 19 testes automatizados, tour de capturas, sonda de desempenho, autoteste de build (`-- --autoteste`).
- Exportação Windows empacotada com avisos de licença do Godot.
- Documentação: README, CLAUDE, ROADMAP, GDD, ARCHITECTURE, ASSET_LICENSES, CLINICAL_VALIDATION, UPA_RESEARCH, TEST_REPORT, docs/.

### Corrigido (encontrado nos testes/capturas)
- Janela da administração declarada no eixo errado (aviso do construtor).
- Letreiro da fachada criado e nunca adicionado à cena (nó órfão) — agora sobre a marquise; teste de regressão de nós órfãos.
- e-PEP com texto escuro sobre painel escuro.
- Placas de porta quebrando palavras; números do monitor ilegíveis.
- Build release falhando ao sair com objetos vivos → encerramento limpo.
- Avisos de tamanho de célula da navegação.
