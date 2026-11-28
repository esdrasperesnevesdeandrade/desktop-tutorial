class_name Encounter
extends RefCounted
## Registro de um atendimento: identidade fictícia, caso, fisiologia e o log
## de tudo o que o jogador fez (perguntas, exame físico, exames, prescrições,
## hipóteses, desfecho). É a fonte de dados do e-PEP e do avaliador.

signal changed
signal lab_ready(exam_id: String)

var id := ""                     ## senha (ex.: "A003")
var patient_name := ""
var age := 0
var sex := "F"
var case_data: Dictionary
var physio: PatientPhysiology
var risk := "verde"

var t_arrival := 0.0
var t_triage := -1.0
var t_called := -1.0
var t_start := -1.0              ## início do atendimento médico
var t_end := -1.0
var room_id := ""

var questions: Array[Dictionary] = []     ## {t, pergunta, topico, resposta, fonte}
var exam_log: Array[Dictionary] = []      ## {t, acao, texto, por}
var vitals_log: Array[Dictionary] = []    ## {t, origem, valores}
var labs: Dictionary = {}                 ## id -> {t_req, t_ready, resultado, pronto}
var prescriptions: Array[Dictionary] = [] ## {t, id, nome}
var hypotheses: Array[String] = []
var notes := ""                           ## evolução livre escrita pelo jogador
var disposition := ""                     ## alta | observacao | transferencia
var orientations: Array[String] = []
var evaluation: Dictionary = {}
var status := "aguardando_cadastro"


func _init(case_dict: Dictionary, ticket: String, name: String, now: float) -> void:
	case_data = case_dict
	id = ticket
	patient_name = name
	var p: Dictionary = case_dict.get("paciente_ficticio", {})
	age = int(p.get("idade", 0))
	sex = p.get("sexo", "F")
	risk = case_dict.get("classificacao_risco", "verde")
	t_arrival = now
	physio = PatientPhysiology.new(case_dict, now)


func tick(now: float) -> void:
	physio.advance_to(now)
	for lab_id in labs:
		var l: Dictionary = labs[lab_id]
		if not l.pronto and now >= l.t_ready:
			l.pronto = true
			var ex: Dictionary = case_data.get("exames", {}).get(lab_id, {})
			if ex.is_empty():
				l.resultado = case_data.get("resultado_padrao_exames", "Sem alterações relevantes.")
			else:
				l.resultado = ex.get("resultado_melhora", ex["resultado"]) if physio.improved() else ex["resultado"]
			lab_ready.emit(lab_id)
			changed.emit()


func informant_label() -> String:
	var inf: Dictionary = case_data.get("informante", {})
	if inf.get("tipo") == "acompanhante":
		return "%s (%s)" % [inf.get("nome", "Acompanhante"), inf.get("relacao", "acompanhante")]
	return "o(a) próprio(a) paciente"


# ---------------------------------------------------------------- ações
func record_triage(now: float) -> void:
	t_triage = now
	physio.advance_to(now)
	vitals_log.append({"t": now, "origem": "Classificação de risco (enfermagem)", "valores": physio.vitals_snapshot()})
	status = "aguardando_atendimento"
	changed.emit()


func ask(question: String, topic: String, now: float, source := "offline") -> String:
	var ans := DialogueResolver.answer(case_data, topic)
	questions.append({"t": now, "pergunta": question, "topico": topic, "resposta": ans, "fonte": source})
	changed.emit()
	return ans


func examine(action: String, now: float, by := "médico(a)") -> String:
	physio.advance_to(now)
	var txt := physio.finding(action)
	exam_log.append({"t": now, "acao": action, "texto": txt, "por": by})
	if action in MedicalData.NURSE_VITALS_COVER or action in ["sinais_vitais_enfermagem", "glicemia_capilar"]:
		vitals_log.append({"t": now, "origem": "Exame (%s)" % by, "valores": physio.vitals_snapshot(), "acao": action})
	changed.emit()
	return txt


func request_lab(exam_id: String, now: float) -> bool:
	if labs.has(exam_id):
		return false
	var e: Dictionary = MedicalData.exams().get(exam_id, {})
	labs[exam_id] = {"t_req": now, "t_ready": now + float(e.get("tempo_min", 30)), "resultado": "", "pronto": false}
	changed.emit()
	return true


func prescribe(item_id: String, now: float) -> String:
	for p in prescriptions:
		if p.id == item_id:
			return "Já prescrito."
	var item: Dictionary = MedicalData.catalog().get(item_id, {})
	prescriptions.append({"t": now, "id": item_id, "nome": item.get("nome", item_id)})
	physio.give(item_id, now)
	changed.emit()
	var iv: Dictionary = case_data.get("intervencoes", {}).get(item_id, {})
	return iv.get("mensagem", "%s registrado e executado pela enfermagem." % item.get("nome", item_id))


func set_hypotheses(list: Array[String]) -> void:
	hypotheses = list
	changed.emit()


func asked(topic: String) -> bool:
	for q in questions:
		if q.topico == topic:
			return true
	return false


func first_time_asked(topic: String) -> float:
	for q in questions:
		if q.topico == topic:
			return q.t
	return INF


func performed(action: String) -> bool:
	for e in exam_log:
		if e.acao == action:
			return true
		if e.acao == "sinais_vitais_enfermagem" and action in MedicalData.NURSE_VITALS_COVER:
			return true
	return false


func prescribed(item_id: String) -> bool:
	for p in prescriptions:
		if p.id == item_id:
			return true
	return false


func prescribed_time(item_id: String) -> float:
	for p in prescriptions:
		if p.id == item_id:
			return p.t
	return INF


func finalize(dest: String, now: float, hygiene_minute: float) -> Dictionary:
	physio.advance_to(now)
	disposition = dest
	t_end = now
	status = "finalizado"
	evaluation = CaseEvaluator.evaluate(self, hygiene_minute)
	changed.emit()
	return evaluation


## Texto do prontuário (também usado na exportação de documentos).
func record_text() -> String:
	var L := PackedStringArray()
	L.append("Paciente: %s · %d anos · %s · Senha %s" % [patient_name, age, "feminino" if sex == "F" else "masculino", id])
	L.append("Classificação de risco: %s" % risk.to_upper())
	L.append("Queixa principal: %s" % case_data.get("queixa_resumo", ""))
	L.append("Informante: %s" % informant_label())
	L.append("\nANAMNESE")
	for q in questions:
		L.append("- [%s] %s → %s" % [_hhmm(q.t), q.pergunta, q.resposta])
	L.append("\nSINAIS VITAIS")
	for v in vitals_log:
		var s: Dictionary = v.valores
		L.append("- [%s] %s: PA %d×%d, FC %d, FR %d, SpO₂ %d%%, Tax %.1f, Glicemia %d" % [_hhmm(v.t), v.origem,
			s.pas, s.pad, s.fc, s.fr, s.spo2, s.temp, s.glicemia])
	L.append("\nEXAME FÍSICO")
	for e in exam_log:
		L.append("- [%s] %s: %s" % [_hhmm(e.t), MedicalData.EXAM_ACTIONS.get(e.acao, [e.acao])[0], e.texto])
	L.append("\nHIPÓTESES DIAGNÓSTICAS")
	for h in hypotheses:
		L.append("- %s" % MedicalData.hypotheses().get(h, h))
	L.append("\nEXAMES COMPLEMENTARES")
	for k in labs:
		var l: Dictionary = labs[k]
		L.append("- %s: %s" % [MedicalData.exams().get(k, {}).get("nome", k), l.resultado if l.pronto else "aguardando (%s)" % _hhmm(l.t_ready)])
	L.append("\nPRESCRIÇÃO / CONDUTA")
	for p in prescriptions:
		L.append("- [%s] %s" % [_hhmm(p.t), p.nome])
	if notes != "":
		L.append("\nEVOLUÇÃO\n" + notes)
	if disposition != "":
		L.append("\nDESFECHO: %s" % {"alta": "Alta médica", "observacao": "Observação", "transferencia": "Transferência"}[disposition])
	return "\n".join(L)


static func _hhmm(t: float) -> String:
	var m := (GameState.shift_start_minute + int(t)) % 1440
	return "%02d:%02d" % [m / 60, m % 60]
