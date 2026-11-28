# Game Design Document — Plantão PE

Versão 0.1 · 2026-11-28 · documento vivo (decisões confirmadas × propostas marcadas)

## 1. Visão
Experiência em primeira pessoa de um(a) médico(a) recém-formado(a) que dá plantões em UPAs de Pernambuco. Combina **exploração 3D**, **raciocínio clínico**, **gestão de tempo** e **carreira**. Tom: realista, respeitoso com o SUS e com profissionais, sem caricatura regional.

Público: estudantes de medicina e enfermagem, recém-formados, entusiastas de simuladores. Uso educacional depende de conteúdo revisado (CLINICAL_VALIDATION.md).

## 2. Pilares
1. **Lugar crível** — UPA pública brasileira, não hospital americano: paredes claras com barrado, longarinas, ventiladores de parede, guichês, placas em português.
2. **Raciocínio, não adivinhação** — o paciente só revela o que é perguntado/examinado; avaliação recompensa condutas seguras e justificáveis.
3. **Pressão humana de plantão** — fila, prioridades, interrupções, cansaço, comunicação com a equipe.
4. **Pernambuco como mundo** — municípios, deslocamentos, eventos culturais (ficcionalizados).

## 3. Loop principal
Aceitar plantão (celular) → deslocar-se (transição) → chegar à UPA → atender fila (anamnese → exame → exames → hipótese → conduta → reavaliação → desfecho) → emergências na sala vermelha → passagem de plantão → **avaliação educacional** → dinheiro virtual, reputação, experiência → cursos/especializações → novas unidades e cargos.

## 4. Sistemas
| Sistema | Fase | Resumo |
|---|---|---|
| Exploração FPS | 1 ✅ | WASD, mouse, E/F, portas, colisões; conforto (sem balanço por padrão, FOV ajustável) |
| Equipamentos | 1 ✅ / 3 | Estados próprios (monitor, desfibrilador, O₂); ligação com fisiologia na Fase 3 |
| e-PEP | 1 🟡 / 2 | Estrutura completa; preenchimento com pacientes na Fase 2; documentos com marca de simulação |
| Pacientes NPC | 2 | Perfil oculto por caso JSON; chegada a pé/cadeira/maca; fila por prioridade |
| Diálogo | 2 | Perguntas livres → tópicos do caso (offline); provedores de IA opcionais apenas reformulam |
| Fisiologia | 3 | Regras determinísticas + máquina de estados; testes automatizados |
| Exames | 3 | Tempos simulados; ECG/RX licenciados e revisados |
| Carreira/economia | 4 | Recém-formado → plantonista clínico → experiente → emergencista → coordenador → gestor |
| Mapa PE | 5 | Municípios e UPAs verificadas; viagens com tela de transição |
| Eventos regionais | 4–5 | São João (Caruaru), Carnaval (Recife/Olinda), alta temporada (Porto de Galinhas), calor no Sertão — **fictícios** |

## 5. Modos
- **Estudante:** dicas contextuais, explicações após decisões, feedback detalhado.
- **Plantonista:** sem dicas, mais autonomia; feedback no fim do plantão.

## 6. Avaliação (fim do plantão)
Pacientes atendidos, casos resolvidos, decisões adequadas, decisões que merecem revisão, oportunidades de aprendizado, tempo médio, reavaliações, segurança do paciente, reputação, remuneração virtual. Critérios **pré-definidos e revisados**; IA generativa não é juiz único. Não recompensar exames/medicações desnecessários; não penalizar conduta justificável diferente do gabarito.

Reputação: qualidade, segurança, comunicação, ética, reavaliação, organização, gestão do tempo.

## 7. Economia (fictícia)
Moeda virtual sem relação com valores reais. Remuneração por plantão depende de unidade, turno, evento e desempenho. Gastos futuros: cursos, veículos, imóveis, equipamentos pessoais.

## 8. Direção de arte e áudio
PBR, luz branca hospitalar (painéis LED 625 mm), sol tropical forte no exterior, noite com postes de vapor de sódio. Áudio: bipes, alarmes, ar-condicionado, conversas ao fundo (Fase 6). Todos os recursos atuais são originais (ASSET_LICENSES.md).

## 9. Ética e conformidade
Sem pacientes/profissionais reais; sem símbolos oficiais; conteúdo clínico validado antes de uso educacional; eventos regionais não são ocorrências reais; LGPD: o jogo não coleta dados pessoais.
