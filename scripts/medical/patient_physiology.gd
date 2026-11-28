class_name PatientPhysiology
extends RefCounted
## Motor fisiológico SIMPLIFICADO e determinístico (Fase 2, versão 0).
## Cada minuto de jogo: efeitos ativos de intervenções levam a variável em
## direção a um alvo com uma taxa; sem efeito ativo, aplica-se a evolução
## sem tratamento do caso. Depois, acoplamentos (ex.: Glasgow ← glicemia).
## Modelo ilustrativo — NÃO é clinicamente validado (CLINICAL_VALIDATION.md).
## Independente da IA conversacional: só o caso e as intervenções o alteram.

const BOUNDS := {"fc": [0.0, 250.0], "pas": [0.0, 260.0], "pad": [0.0, 160.0], "fr": [0.0, 60.0],
	"spo2": [50.0, 100.0], "temp": [30.0, 43.0], "glicemia": [10.0, 900.0], "glasgow": [3.0, 15.0],
	"dor": [0.0, 10.0], "tec": [0.5, 10.0]}

var case_data: Dictionary
var state: Dictionary = {}
var given: Array[Dictionary] = []      ## {id, t}
var flags: Dictionary = {}             ## flag → minuto em que surgiu
var minute := 0                        ## minuto de simulação já processado
var _melhora_since := -1.0


func _init(c: Dictionary, start_minute: float = 0.0) -> void:
	case_data = c
	state = (c.get("sinais_vitais_iniciais", {}) as Dictionary).duplicate()
	minute = int(start_minute)


## Avança a simulação até `now` (minutos de jogo absolutos).
func advance_to(now: float) -> void:
	while minute < int(now):
		minute += 1
		_step(minute)


func _step(t: int) -> void:
	var drift: Dictionary = case_data.get("evolucao_sem_tratamento", {})
	var active := {}   # var -> efeito mais recente
	for g in given:
		var iv: Dictionary = case_data.get("intervencoes", {}).get(g.id, {})
		for e in iv.get("efeitos", []):
			var rel: float = t - float(g.t)
			var ini := float(e.get("inicio", 0))
			var dur := float(e.get("duracao", 0))
			if rel >= ini and (dur <= 0.0 or rel < ini + dur):
				active[e["var"]] = e
	for v in state:
		if not (state[v] is float or state[v] is int):
			continue
		var val := float(state[v])
		if active.has(v):
			var e: Dictionary = active[v]
			val = move_toward(val, float(e["alvo"]), absf(float(e["taxa"])))
		elif drift.has(v):
			var d: Dictionary = drift[v]
			var taxa := float(d["taxa"])
			var lim := float(d.get("limite", val))
			val = maxf(val + taxa, lim) if taxa < 0 else minf(val + taxa, lim)
		if BOUNDS.has(v):
			val = clampf(val, BOUNDS[v][0], BOUNDS[v][1])
		state[v] = val
	for cpl in case_data.get("acoplamentos", []):
		var src := float(state.get(cpl["fonte"], 0))
		for f in cpl["faixas"]:
			if src >= float(f[0]) and src < float(f[1]):
				# Acoplamento não sobrepõe um efeito ativo explícito na mesma variável.
				if not active.has(cpl["var"]):
					state[cpl["var"]] = float(f[2])
				break
	_update_melhora(t)


func give(id: String, now: float) -> void:
	advance_to(now)
	now = maxf(now, float(minute))   # o tempo do jogo nunca volta
	given.append({"id": id, "t": now})
	var iv: Dictionary = case_data.get("intervencoes", {}).get(id, {})
	for f in iv.get("flags", []):
		if not flags.has(f):
			flags[f] = now


func _update_melhora(t: float) -> void:
	var cond: Dictionary = case_data.get("melhora_quando", {})
	var ok := false
	if cond.has("flags"):
		ok = true
		for f in cond["flags"]:
			if not flags.has(f):
				ok = false
	elif cond.has("var"):
		ok = float(state.get(cond["var"], 0)) >= float(cond.get("min", 0))
	if ok and _melhora_since < 0:
		_melhora_since = t
	elif not ok:
		_melhora_since = -1.0


func improved() -> bool:
	var cond: Dictionary = case_data.get("melhora_quando", {})
	return _melhora_since >= 0 and float(minute) - _melhora_since >= float(cond.get("apos_min", 0))


func value(v: String) -> float:
	return float(state.get(v, 0))


## Texto do achado de uma ação de exame físico no estado atual.
func finding(action: String) -> String:
	match action:
		"pressao_arterial":
			return "PA %d × %d mmHg" % [roundi(value("pas")), roundi(value("pad"))]
		"pulso":
			return "FC %d bpm, pulso %s, %s" % [roundi(value("fc")), "regular" if state.get("ritmo", "sinusal") == "sinusal" else "irregular",
				"cheio" if value("pas") >= 90 else "fino"]
		"frequencia_respiratoria":
			return "FR %d irpm" % roundi(value("fr"))
		"saturacao":
			return "SpO₂ %d%%" % roundi(value("spo2"))
		"temperatura":
			return "Temperatura axilar %.1f °C" % value("temp")
		"glicemia_capilar":
			return "Glicemia capilar %d mg/dL" % roundi(value("glicemia"))
		"sinais_vitais_enfermagem":
			return "Enfermagem: PA %d×%d · FC %d · FR %d · SpO₂ %d%% · Tax %.1f °C" % [roundi(value("pas")), roundi(value("pad")),
				roundi(value("fc")), roundi(value("fr")), roundi(value("spo2")), value("temp")]
	var ef: Dictionary = case_data.get("exame_fisico", {}).get(action, {})
	var text := ""
	if ef.is_empty():
		text = "Sem alterações ao exame."
	else:
		text = ef.get("melhora", ef["inicial"]) if improved() else ef["inicial"]
	if action == "consciencia":
		text = "Glasgow %d. %s" % [roundi(value("glasgow")), text]
	return text


func vitals_snapshot() -> Dictionary:
	return {"pas": roundi(value("pas")), "pad": roundi(value("pad")), "fc": roundi(value("fc")), "fr": roundi(value("fr")),
		"spo2": roundi(value("spo2")), "temp": snappedf(value("temp"), 0.1), "glicemia": roundi(value("glicemia")),
		"glasgow": roundi(value("glasgow")), "dor": roundi(value("dor"))}
