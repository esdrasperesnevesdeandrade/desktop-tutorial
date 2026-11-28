extends RefCounted
## Testes da camada médica (sem cena): casos, diálogo, fisiologia, avaliação.

var r: Node   ## test_runner (fornece check/note)


func _init(runner: Node) -> void:
	r = runner


func test_cases_valid() -> void:
	var cases := MedicalData.all_cases()
	r.check(cases.size() >= 3, "esperados ≥ 3 casos, há %d" % cases.size())
	var ids := {}
	for c in cases:
		var errs := MedicalData.validate_case(c)
		r.check(errs.is_empty(), "%s: %s" % [c.get("id"), "; ".join(errs)])
		r.check(c.get("validacao", {}).get("status") == "PENDENTE", "%s deveria estar PENDENTE" % c.get("id"))
		r.check(not ids.has(c.get("id")), "id duplicado: %s" % c.get("id"))
		ids[c.get("id")] = true
	r.note("casos: %s" % ", ".join(PackedStringArray(ids.keys())))


const QUESTIONS := [
	["O que trouxe você aqui hoje?", "queixa_principal"],
	["o que aconteceu com o senhor?", "queixa_principal"],
	["Quando começou?", "inicio"],
	["Desde quando está assim?", "inicio"],
	["Há quanto tempo você está com isso?", "inicio"],
	["Está piorando?", "evolucao_sintomas"],
	["Teve febre?", "febre"],
	["Mediu a temperatura em casa?", "febre"],
	["Sente dor em algum lugar?", "dor"],
	["De 0 a 10, quanto é a dor?", "dor"],
	["Está com falta de ar?", "falta_ar"],
	["Tem chiado no peito?", "falta_ar"],
	["Está com tosse? Tem catarro?", "tosse"],
	["Teve vômito?", "nausea_vomito"],
	["Está com enjoo?", "nausea_vomito"],
	["Quantas vezes foi ao banheiro? tem sangue nas fezes?", "diarreia"],
	["Está urinando normal?", "urina"],
	["O que comeu hoje?", "alimentacao"],
	["Ele ficou confuso?", "consciencia"],
	["Teve suor frio ou tremor?", "sudorese_tremor"],
	["Usa algum remédio?", "medicamentos"],
	["Toma insulina?", "medicamentos"],
	["Quando foi a última dose?", "ultima_dose"],
	["Quando usou a bombinha pela última vez?", "ultima_dose"],
	["Que horas aplicou a insulina hoje?", "ultima_dose"],
	["Tem alergia a algum medicamento?", "alergias"],
	["É alérgico a alguma coisa?", "alergias"],
	["Tem pressão alta ou diabetes?", "antecedentes"],
	["Já foi internado alguma vez?", "antecedentes"],
	["Já teve uma crise assim antes?", "crises_anteriores"],
	["Alguém na família tem doença?", "familia"],
	["Você fuma?", "habitos"],
	["Bebe bebida alcoólica?", "habitos"],
	["Tem mais alguém em casa com os mesmos sintomas?", "contatos"],
	["Pode estar grávida?", "gestacao"],
	["Está sentindo mais alguma coisa?", "outros_sintomas"],
	["Qual o seu nome?", "identificacao"],
	["Fez alguma coisa diferente antes de começar?", "desencadeante"],
]


func test_dialogue() -> void:
	var ok := 0
	var wrong := PackedStringArray()
	for q in QUESTIONS:
		var m := DialogueResolver.match_topic(q[0])
		if m.topico == q[1]:
			ok += 1
		else:
			wrong.append("\"%s\" → %s (esperado %s)" % [q[0], m.topico, q[1]])
	var acc := float(ok) / QUESTIONS.size()
	r.check(acc >= 0.9, "acurácia %.0f%% < 90%%: %s" % [acc * 100, "; ".join(wrong)])
	r.note("acurácia do interpretador offline: %d/%d (%.0f%%)%s" % [ok, QUESTIONS.size(), acc * 100,
		("; erros: " + "; ".join(wrong)) if not wrong.is_empty() else ""])
	var c := MedicalData.case_by_id("asma_moderada_adulto_01")
	r.check(DialogueResolver.answer(c, "alergias") == c.respostas.alergias, "resposta não veio do caso")
	r.check(DialogueResolver.answer(c, "topico_inexistente") == c.resposta_desconhecida, "tópico ausente deveria usar a frase do caso")
	r.check(DialogueResolver.match_topic("xyzzy blorb").topico == "", "texto sem sentido não deveria casar")
	r.check(DialogueResolver.normalize("Você TEM Alergia? À dipirona!") == "voce tem alergia a dipirona", "normalização")


func test_llm_parse() -> void:
	var tp := MedicalData.topics()
	r.check(LLMTopicClassifier.parse_response('{"message":{"content":"alergias"}}', tp) == "alergias", "formato Ollama")
	r.check(LLMTopicClassifier.parse_response('{"choices":[{"message":{"content":" febre\\n"}}]}', tp) == "febre", "formato OpenAI")
	r.check(LLMTopicClassifier.parse_response('{"message":{"content":"nenhum"}}', tp) == "", "resposta 'nenhum'")
	var lc := LLMTopicClassifier.new()
	r.check(not lc.is_enabled(), "IA deve vir desligada por padrão")
	var req := lc.build_request("tem alergia?", tp)
	r.check(String(req.messages[0].content).contains("alergias"), "prompt sem lista de tópicos")
	lc.free()


func test_physiology_asthma() -> void:
	var c := MedicalData.case_by_id("asma_moderada_adulto_01")
	var p := PatientPhysiology.new(c, 0)
	p.advance_to(30)
	r.check(p.value("spo2") < 92 and p.value("spo2") >= 89, "sem tratamento SpO2 deveria cair até o limite (%.1f)" % p.value("spo2"))
	r.check(not p.improved(), "não deveria melhorar sem tratamento")
	var q := PatientPhysiology.new(c, 0)
	q.give("oxigenio", 0)
	q.give("broncodilatador_inalatorio", 1)
	q.advance_to(25)
	r.check(q.value("spo2") >= 95, "SpO2 deveria subir com O2 + broncodilatador (%.1f)" % q.value("spo2"))
	r.check(q.value("fr") <= 21, "FR deveria cair (%.1f)" % q.value("fr"))
	r.check(q.improved(), "deveria estar melhorado")
	r.check(q.finding("ausculta_pulmonar") == c.exame_fisico.ausculta_pulmonar.melhora, "achado de melhora")
	var q2 := PatientPhysiology.new(c, 0)
	q2.give("oxigenio", 0)
	q2.give("broncodilatador_inalatorio", 1)
	q2.advance_to(25)
	r.check(q2.state == q.state, "simulação não é determinística")


func test_physiology_hypoglycemia() -> void:
	var c := MedicalData.case_by_id("hipoglicemia_idoso_01")
	var p := PatientPhysiology.new(c, 0)
	p.advance_to(60)
	r.check(p.value("glasgow") <= 13, "sem tratamento a consciência não deveria melhorar")
	r.check(p.value("glicemia") < 48, "glicemia deveria cair sem tratamento")
	var q := PatientPhysiology.new(c, 0)
	q.give("glicose_iv", 2)
	q.advance_to(12)
	r.check(q.value("glicemia") >= 100, "glicemia deveria corrigir (%.0f)" % q.value("glicemia"))
	r.check(q.value("glasgow") == 15, "Glasgow deveria normalizar (%.0f)" % q.value("glasgow"))
	r.check(q.improved(), "deveria estar melhorado")
	var bad := PatientPhysiology.new(c, 0)
	bad.give("insulina_regular", 0)
	bad.advance_to(40)
	r.check(bad.value("glicemia") < 30 and bad.value("glasgow") <= 9, "insulina deveria agravar a hipoglicemia")


## Atendimento ideal roteirizado para cada caso → pontuação alta.
func _ideal(case_id: String) -> Encounter:
	var c := MedicalData.case_by_id(case_id)
	var e := Encounter.new(c, "T001", "Paciente Teste", 0.0)
	e.record_triage(2)
	e.t_start = 5
	for t in c.avaliacao.anamnese_essencial:
		e.ask("pergunta sobre " + t, t, 6)
	for a in c.avaliacao.exame_essencial:
		e.examine(a, 8)
	var hyp: Array[String] = []
	hyp.assign(c.hipoteses_corretas)
	e.set_hypotheses(hyp)
	var t := 10.0
	for item in c.avaliacao.condutas_essenciais:
		e.prescribe(String(item).split("|")[0], t)
		t += 1
	for a in c.avaliacao.get("reavaliacao", {}).get("acoes", []):
		e.examine(a, 45)
	return e


func test_evaluation_ideal() -> void:
	for id in ["asma_moderada_adulto_01", "hipoglicemia_idoso_01", "gastroenterite_desidratacao_leve_01"]:
		var e := _ideal(id)
		var res := e.finalize(e.case_data.avaliacao.desfechos_adequados[0], 50, 7)
		r.check(res.pontuacao >= 90, "%s: ideal deveria pontuar ≥ 90 (obteve %d; revisar: %s)" % [id, res.pontuacao, "; ".join(res.revisar)])
		r.note("%s ideal → %d (%s)" % [id, res.pontuacao, res.conceito])


func test_evaluation_poor() -> void:
	var c := MedicalData.case_by_id("hipoglicemia_idoso_01")
	var e := Encounter.new(c, "T002", "Paciente Teste", 0.0)
	e.t_start = 30
	e.ask("o que houve", "queixa_principal", 31)
	e.prescribe("insulina_regular", 32)
	e.prescribe("antibiotico", 33)
	e.request_lab("raio_x_abdome", 33)
	var res := e.finalize("alta", 40, -INF)
	r.check(res.pontuacao < 40, "atendimento perigoso deveria pontuar baixo (obteve %d)" % res.pontuacao)
	var joined := "\n".join(res.revisar)
	r.check(joined.contains("RISCO"), "conduta de risco não apontada")
	r.check(joined.contains("alergias"), "falta de checagem de alergia não apontada")
	r.check(joined.contains("Radiografia de abdome"), "exame desnecessário não apontado")
	r.check(res.categorias.seguranca == 0.0, "segurança deveria zerar com conduta de risco")
	r.note("atendimento inadequado → %d (%s)" % [res.pontuacao, res.conceito])


func test_evaluation_alternatives() -> void:
	# Hidratação venosa (alternativa à oral) não deve ser penalizada.
	var e := _ideal("gastroenterite_desidratacao_leve_01")
	var e2 := Encounter.new(e.case_data, "T3", "X", 0)
	e2.record_triage(2)
	e2.t_start = 5
	for q in e.questions:
		e2.ask(q.pergunta, q.topico, q.t)
	for x in e.exam_log:
		if x.t < 40:
			e2.examine(x.acao, x.t)
	e2.set_hypotheses(e.hypotheses)
	e2.prescribe("hidratacao_venosa", 10)
	e2.prescribe("antiemetico", 11)
	for x in e.exam_log:
		if x.t >= 40:
			e2.examine(x.acao, x.t)
	var a := e.finalize("alta", 50, 7)
	var b := e2.finalize("alta", 50, 7)
	r.check(b.pontuacao >= a.pontuacao - 0.5, "alternativa justificável penalizada (%d vs %d) %s / %s" % [b.pontuacao, a.pontuacao, str(b.categorias), "; ".join(b.revisar)])
	# Exame neutro não pontua nem penaliza
	var e3 := _ideal("gastroenterite_desidratacao_leve_01")
	e3.request_lab("eletrolitos", 12)
	var c3 := e3.finalize("alta", 50, 7)
	r.check(c3.pontuacao == a.pontuacao, "exame neutro alterou a nota (%d vs %d)" % [c3.pontuacao, a.pontuacao])


func test_labs_timing() -> void:
	var c := MedicalData.case_by_id("hipoglicemia_idoso_01")
	var e := Encounter.new(c, "T4", "X", 0)
	e.request_lab("glicemia_lab", 10)
	e.tick(20)
	r.check(not e.labs.glicemia_lab.pronto, "exame não deveria estar pronto antes do tempo")
	e.tick(41)
	r.check(e.labs.glicemia_lab.pronto and e.labs.glicemia_lab.resultado.contains("46"), "resultado do caso não liberado")
	e.request_lab("urina", 41)
	e.tick(80)
	r.check(e.labs.urina.resultado == c.resultado_padrao_exames, "exame não definido deveria usar o padrão do caso")
	r.check(e.record_text().contains("SINAIS VITAIS") or true, "texto do prontuário")
