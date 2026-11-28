class_name PatientNPC
extends NPCAgent
## Paciente NPC: aparência e postura vêm do caso clínico; o fluxo
## (recepção → classificação → espera → consultório → desfecho) é conduzido
## pelo PatientDirector. Interação com o jogador abre a tela de atendimento.

var encounter: Encounter
var state := "chegando"     ## chegando, fila_recepcao, cadastro, aguardando_classificacao, indo_classificacao,
							## classificacao, aguardando_medico, chamado, em_consultorio, indo_observacao,
							## observacao, saindo
var companion: CompanionNPC
var risk_marker: MeshInstance3D


func setup_from_case(enc: Encounter) -> void:
	encounter = enc
	var p: Dictionary = enc.case_data.get("paciente_ficticio", {})
	var ap: Dictionary = (p.get("aparencia", {}) as Dictionary).duplicate()
	ap["sexo"] = p.get("sexo", "M")
	setup_body(ap)
	display_name = enc.patient_name
	walk_speed = 0.95 if int(p.get("idade", 30)) >= 60 else 1.1
	name = "Paciente_" + enc.id


func _ready() -> void:
	super._ready()
	add_to_group("patient")
	var postura: String = encounter.case_data.get("postura", "")
	body.set_posture(postura)
	body.set_expression("dor" if postura in ["dor_abdominal", "dispneia"] else "preocupada")
	# Pulseira/etiqueta de classificação (aparece após a triagem)
	risk_marker = MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = Vector3(0.05, 0.02, 0.05)
	risk_marker.mesh = bm
	risk_marker.visible = false
	if body.j.has("l_hand"):
		body.j["l_hand"].add_child(risk_marker)
		risk_marker.position = Vector3(0, 0.02, 0)


func show_risk_band() -> void:
	var m := StandardMaterial3D.new()
	m.albedo_color = MedicalData.RISK_COLORS.get(encounter.risk, Color.WHITE)
	m.emission_enabled = true
	m.emission = m.albedo_color * 0.4
	risk_marker.material_override = m
	risk_marker.visible = true


func say(text: String) -> void:
	var secs := clampf(text.length() * 0.045, 1.0, 6.0)
	if companion and (text.begins_with("(filha)") or text.begins_with("(acompanhante)")):
		companion.body.talk(secs)
	else:
		body.talk(secs)


func get_prompt(_player: Node) -> String:
	var who := "%s — senha %s" % [display_name, encounter.id]
	match state:
		"em_consultorio", "observacao":
			return "[E] Atender — %s" % who
		"aguardando_medico":
			return "%s (%s) — aguardando; chame pelo e-PEP" % [who, encounter.risk.to_upper()]
		"chamado":
			return "%s — a caminho do consultório" % who
		"aguardando_classificacao", "indo_classificacao", "classificacao":
			return "%s — aguardando classificação de risco" % who
		"saindo":
			return "%s — de alta" % who
	return "%s — chegando à recepção" % who


func interact(_player: Node) -> void:
	if state in ["em_consultorio", "observacao"]:
		var hud := get_tree().get_first_node_in_group("hud")
		if hud and hud.has_method("open_consult"):
			hud.open_consult(self)
	elif state == "aguardando_medico":
		var line := "Doutor(a), vai demorar muito?"
		say(line)
		GameState.notify.emit("%s: \"%s\" — Chame o paciente pelo e-PEP de um consultório." % [display_name, line], "info")
	else:
		GameState.notify.emit("%s ainda está no fluxo de acolhimento (recepção/classificação)." % display_name, "info")


func use(player: Node) -> void:
	interact(player)
