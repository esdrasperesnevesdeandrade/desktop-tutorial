class_name CaseEvaluator
extends RefCounted
## Avaliação educacional de um atendimento com critérios PRÉ-DEFINIDOS no caso
## (sem julgamento por IA generativa). Pesos: anamnese 15, exame físico 15,
## hipótese 15, conduta 25, desfecho 10, segurança 10, reavaliação 10.
## - Não recompensa exames/medicações desnecessários (sem pontos, com nota).
## - Condutas aceitáveis/alternativas não são penalizadas.

const W := {"anamnese": 15, "exame": 15, "hipotese": 15, "conduta": 25, "desfecho": 10, "seguranca": 10, "reavaliacao": 10}
const HYGIENE_WINDOW := 30.0   ## minutos antes do primeiro exame físico


static func evaluate(e: Encounter, hygiene_minute: float = -INF) -> Dictionary:
	var c := e.case_data
	var av: Dictionary = c.get("avaliacao", {})
	var good: Array[String] = []
	var review: Array[String] = []
	var learn: Array[String] = []
	var score := {}
	var cat := MedicalData.catalog()
	var topics := MedicalData.topics()

	# --- Anamnese
	var ess: Array = av.get("anamnese_essencial", [])
	var hit := 0
	var missed := PackedStringArray()
	for t in ess:
		if e.asked(t):
			hit += 1
		else:
			missed.append(topics.get(t, {}).get("rotulo", t))
	score["anamnese"] = _frac(hit, ess.size()) * W.anamnese
	if missed.is_empty():
		good.append("Anamnese dirigida completa nos pontos essenciais.")
	else:
		review.append("Anamnese: não foram investigados — %s." % ", ".join(missed))

	# --- Exame físico
	ess = av.get("exame_essencial", [])
	hit = 0
	missed = PackedStringArray()
	for a in ess:
		if e.performed(a):
			hit += 1
		else:
			missed.append(MedicalData.EXAM_ACTIONS.get(a, [a])[0])
	score["exame"] = _frac(hit, ess.size()) * W.exame
	if missed.is_empty():
		good.append("Exame físico essencial realizado.")
	else:
		review.append("Exame físico: faltou — %s." % ", ".join(missed))

	# --- Hipótese
	var correct := false
	var acceptable := false
	for h in e.hypotheses:
		if h in c.get("hipoteses_corretas", []):
			correct = true
		elif h in c.get("hipoteses_aceitaveis", []):
			acceptable = true
	if correct:
		score["hipotese"] = W.hipotese
		good.append("Hipótese diagnóstica principal adequada.")
	elif acceptable:
		score["hipotese"] = W.hipotese * 0.66
		review.append("Hipótese aceitável, mas a principal seria: %s." % c.get("diagnostico_referencia", ""))
	else:
		score["hipotese"] = 0.0
		review.append("Hipótese diagnóstica principal não registrada. Referência: %s." % c.get("diagnostico_referencia", ""))

	# --- Conduta
	ess = av.get("condutas_essenciais", [])
	hit = 0
	missed = PackedStringArray()
	for item in ess:
		var alts := String(item).split("|")
		var ok := false
		for a in alts:
			if e.prescribed(a):
				ok = true
		if ok:
			hit += 1
		else:
			var names := PackedStringArray()
			for a in alts:
				names.append(cat.get(a, {}).get("nome", a))
			missed.append(" ou ".join(names))
	var conduta := _frac(hit, ess.size()) * W.conduta
	if missed.is_empty():
		good.append("Tratamento essencial instituído.")
	else:
		review.append("Conduta: faltou — %s." % "; ".join(missed))
	var risk: Dictionary = av.get("condutas_risco", {})
	var unnecessary: Dictionary = av.get("condutas_desnecessarias", {})
	var risk_count := 0
	for p in e.prescriptions:
		if risk.has(p.id):
			risk_count += 1
			conduta -= 10.0
			review.append("Conduta de RISCO — %s: %s" % [p.nome, risk[p.id]])
		elif unnecessary.has(p.id):
			conduta -= 3.0
			review.append("Uso não indicado — %s: %s" % [p.nome, unnecessary[p.id]])
	var lab_ess: Array = av.get("exames_essenciais", [])
	var lab_neutral: Array = av.get("exames_neutros", [])
	var extra_labs := PackedStringArray()
	for lab in e.labs:
		if lab in lab_ess:
			good.append("Exame complementar pertinente: %s." % MedicalData.exams()[lab].nome)
		elif not lab in lab_neutral:
			extra_labs.append(MedicalData.exams().get(lab, {}).get("nome", lab))
			conduta -= 2.0
	if not extra_labs.is_empty():
		review.append("Exames sem indicação neste caso (não agregam ao raciocínio): %s." % ", ".join(extra_labs))
	for lab in lab_ess:
		if not e.labs.has(lab):
			review.append("Exame essencial não solicitado: %s." % MedicalData.exams().get(lab, {}).get("nome", lab))
	score["conduta"] = clampf(conduta, 0.0, W.conduta)

	# --- Desfecho
	var d := e.disposition
	var improved := e.physio.improved()
	if d in av.get("desfechos_adequados", []):
		score["desfecho"] = W.desfecho
		good.append("Desfecho adequado: %s." % _dest(d))
	elif d in av.get("desfechos_aceitaveis", []):
		score["desfecho"] = W.desfecho * 0.7
		good.append("Desfecho aceitável: %s." % _dest(d))
	else:
		score["desfecho"] = 0.0
		review.append("Desfecho a rever (%s): %s" % [_dest(d), av.get("desfechos_inadequados", {}).get(d, "não indicado neste caso.")])
	if d == "alta" and av.get("alta_exige_melhora", false) and not improved:
		score["desfecho"] = 0.0
		review.append("Alta sem melhora clínica documentada — risco para a segurança do paciente.")

	# --- Segurança
	var seg := 0.0
	var first_exam := INF
	for x in e.exam_log:
		if x.por == "médico(a)":
			first_exam = minf(first_exam, x.t)
	if first_exam == INF or (hygiene_minute > -INF and hygiene_minute <= first_exam and first_exam - hygiene_minute <= HYGIENE_WINDOW):
		seg += W.seguranca * 0.5
		if first_exam != INF:
			good.append("Higienização das mãos antes do exame físico.")
	else:
		review.append("Higienize as mãos antes de examinar o paciente (pia do consultório, tecla F).")
	var first_med := INF
	for p in e.prescriptions:
		if cat.get(p.id, {}).get("medicamento", false):
			first_med = minf(first_med, p.t)
	var allergy_asked_before := e.first_time_asked("alergias") <= first_med
	if first_med == INF or allergy_asked_before:
		seg += W.seguranca * 0.5
		if first_med != INF:
			good.append("Alergias investigadas antes de prescrever medicamentos.")
	else:
		review.append("Pergunte sobre alergias ANTES de prescrever medicamentos.")
	for item in av.get("alergia_relevante", []):
		if e.prescribed(item) and e.first_time_asked("alergias") > e.prescribed_time(item):
			review.append("SEGURANÇA — %s" % av.get("alergia_texto", "Medicamento prescrito sem checar alergia relevante."))
			seg = 0.0
	if risk_count > 0:
		seg = 0.0
	score["seguranca"] = seg

	# --- Reavaliação
	var re: Dictionary = av.get("reavaliacao", {})
	var re_ok := false
	if re.is_empty():
		re_ok = true
	else:
		var t0 := INF
		for item in re.get("apos", []):
			for a in String(item).split("|"):
				t0 = minf(t0, e.prescribed_time(a))
		if t0 < INF:
			for x in e.exam_log:
				var acao: String = x.acao
				var covers: bool = acao in re.get("acoes", []) or (acao == "sinais_vitais_enfermagem" and "sinais_vitais_enfermagem" in re.get("acoes", []))
				if covers and x.t >= t0 + float(re.get("min_apos", 0)):
					re_ok = true
	score["reavaliacao"] = W.reavaliacao if re_ok else 0.0
	if re_ok and not re.is_empty():
		good.append("Paciente reavaliado após o tratamento.")
	elif not re.is_empty():
		review.append("Reavalie o paciente alguns minutos após o tratamento (sinais vitais/exame dirigido) antes de decidir o desfecho.")

	# --- Tempos
	var wait := (e.t_start - e.t_arrival) if e.t_start >= 0 else 0.0
	var target: int = MedicalData.WAIT_TARGET.get(e.risk, 120)
	var dur := (e.t_end - e.t_start) if e.t_start >= 0 and e.t_end >= 0 else 0.0
	if wait > target:
		review.append("Tempo de espera (%d min) acima do alvo para %s (%d min)." % [roundi(wait), e.risk, target])

	var total := 0.0
	for k in score:
		total += score[k]
	total = roundf(total)
	learn.append(c.get("explicacao_educacional", ""))
	if not c.get("orientacoes_alta", []).is_empty() and d == "alta":
		learn.append("Orientações de alta recomendadas: " + "; ".join(PackedStringArray(c["orientacoes_alta"])) + ".")
	var grade := "Precisa revisar"
	if total >= 85:
		grade = "Excelente"
	elif total >= 70:
		grade = "Adequado"
	elif total >= 50:
		grade = "Parcial"
	return {
		"caso": c.get("id"), "titulo": c.get("titulo"), "pontuacao": total, "conceito": grade,
		"categorias": score, "pesos": W, "adequadas": good, "revisar": review, "aprendizado": learn,
		"diagnostico_referencia": c.get("diagnostico_referencia", ""),
		"espera_min": roundi(wait), "espera_alvo_min": target, "duracao_min": roundi(dur),
		"reavaliou": re_ok, "melhorou": improved, "condutas_risco": risk_count,
		"reputacao": clampi(roundi((total - 60.0) / 8.0), -5, 5),
		"validacao_conteudo": c.get("validacao", {}).get("status", "PENDENTE"),
	}


static func _frac(a: int, b: int) -> float:
	return 1.0 if b == 0 else float(a) / float(b)


static func _dest(d: String) -> String:
	return {"alta": "alta", "observacao": "observação", "transferencia": "transferência"}.get(d, "não definido")
