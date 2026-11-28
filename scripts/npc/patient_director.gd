class_name PatientDirector
extends Node
## Orquestra o fluxo da UPA: chegada → recepção (cadastro) → espera →
## classificação de risco (enfermagem) → espera por prioridade → chamada pelo
## médico (e-PEP) → consultório → desfecho (alta, observação, transferência).
## Também cria a equipe fictícia e emite alertas da enfermagem.

signal queue_changed
signal encounter_finished(enc: Encounter, result: Dictionary)

const SPAWN := Vector3(11.5, 0, 37.0)
const EXIT := Vector3(11.5, 0, 37.5)
const RECEPTION := Vector3(10.0, 0, 19.85)
const RECEPTION_QUEUE := [Vector3(10.0, 0, 20.8), Vector3(10.0, 0, 21.7), Vector3(10.0, 0, 22.6)]
const CADASTRO_SECONDS := 3.0
const TRIAGE_SECONDS := 6.0

## Agenda padrão de chegadas (minutos de jogo após o início do plantão).
var schedule: Array[Dictionary] = [
	{"caso": "gastroenterite_desidratacao_leve_01", "min": 2.0},
	{"caso": "asma_moderada_adulto_01", "min": 7.0},
	{"caso": "hipoglicemia_idoso_01", "min": 12.0},
]
var auto_schedule := true

var builder: UPABuilder
var patients: Array[PatientNPC] = []
var finished: Array[Dictionary] = []
var staff: Dictionary = {}           ## papel → StaffNPC
var _ticket := 0
var _reception_busy: PatientNPC
var _triage_busy: PatientNPC
var _alerts: Dictionary = {}


func _ready() -> void:
	add_to_group("patient_director")
	builder = get_tree().get_first_node_in_group("upa_builder") as UPABuilder
	_spawn_staff.call_deferred()


# ------------------------------------------------------------------- equipe
func _spawn_staff() -> void:
	var defs := [
		{"papel": "recepcao_1", "nome": "Recepcionista Ana (fictícia)", "sala": "espera", "seat": "escritorio", "near": Vector3(8.8, 0, 18.1),
			"cfg": {"altura": 1.6, "sexo": "F", "pele": 3, "camisa": Color(0.92, 0.93, 0.95), "calca": Color(0.15, 0.15, 0.2), "cabelo": "preso", "roupa": "recepcao"},
			"postura": "digitando", "falas": ["Bom dia, doutor(a)! O cadastro está em dia.", "A senha é chamada no painel da espera."]},
		{"papel": "recepcao_2", "nome": "Recepcionista Marcos (fictício)", "sala": "espera", "seat": "escritorio", "near": Vector3(11.2, 0, 18.1),
			"cfg": {"altura": 1.74, "sexo": "M", "pele": 4, "camisa": Color(0.92, 0.93, 0.95), "calca": Color(0.15, 0.15, 0.2), "cabelo": "curto", "roupa": "recepcao"},
			"postura": "digitando", "falas": ["Qualquer coisa é só chamar, doutor(a)."]},
		{"papel": "triagem", "nome": "Enfermeira Carla (fictícia)", "sala": "classificacao", "seat": "escritorio", "near": Vector3(18, 0, 20.9),
			"cfg": {"altura": 1.63, "sexo": "F", "pele": 2, "camisa": Color(0.25, 0.55, 0.65), "cabelo": "preso", "roupa": "scrubs"},
			"postura": "digitando", "falas": []},
		{"papel": "posto", "nome": "Técnico de enfermagem Rafael (fictício)", "sala": "posto", "seat": "escritorio", "near": Vector3(19.4, 0, 11.1),
			"cfg": {"altura": 1.78, "sexo": "M", "pele": 5, "camisa": Color(0.3, 0.6, 0.5), "cabelo": "curto", "roupa": "scrubs"},
			"postura": "digitando", "falas": []},
		{"papel": "seguranca", "nome": "Vigilante Edson (fictício)", "pos": Vector3(6.6, 0, 25.0), "yaw": PI * 0.75,
			"cfg": {"altura": 1.8, "sexo": "M", "pele": 3, "cabelo": "careca", "roupa": "seguranca", "biotipo": "robusto"},
			"falas": ["Tudo tranquilo na entrada, doutor(a).", "Qualquer confusão na recepção eu chamo o senhor(a)."]},
		{"papel": "vermelha", "nome": "Enfermeira Patrícia (fictícia)", "pos": Vector3(35.5, 0, 10.4), "yaw": PI,
			"cfg": {"altura": 1.66, "sexo": "F", "pele": 1, "camisa": Color(0.55, 0.25, 0.45), "cabelo": "longo", "roupa": "scrubs"},
			"falas": ["Sala vermelha conferida: carro de emergência lacrado, desfibrilador testado.", "Os pacientes graves chegam direto pra cá, doutor(a)."]},
		{"papel": "limpeza", "nome": "Auxiliar de limpeza Dona Lúcia (fictícia)", "pos": Vector3(4, 0, 14.5), "yaw": 0.0,
			"cfg": {"altura": 1.55, "sexo": "F", "pele": 4, "camisa": Color(0.2, 0.35, 0.6), "calca": Color(0.2, 0.35, 0.6), "cabelo": "preso", "biotipo": "robusto"},
			"falas": ["Cuidado que o chão tá molhado ali no fim do corredor!", "Bom plantão, doutor(a)!"], "ronda": [Vector3(4, 0, 14.6), Vector3(24, 0, 14.4), Vector3(37, 0, 14.6)]},
	]
	for d in defs:
		var s := StaffNPC.new()
		s.setup_body(d["cfg"])
		s.display_name = d["nome"]
		s.role = d["papel"]
		s.name = "Equipe_" + d["papel"]
		for l in d.get("falas", []):
			s.lines.append(l)
		s.walk_speed = 1.0
		get_parent().add_child(s)
		if d.has("seat"):
			var seat := builder.free_seat(d["sala"], d["seat"], d["near"])
			if not seat.is_empty():
				s.sit_on(seat)
		else:
			s.global_position = d["pos"]
			s.rotation.y = d["yaw"]
		if d.has("postura"):
			s.body.set_posture(d["postura"])
		if d.has("ronda"):
			var pts: Array[Vector3] = []
			for p in d["ronda"]:
				pts.append(p)
			s.start_patrol(pts)
		staff[d["papel"]] = s


func staff_line(s: StaffNPC) -> String:
	match s.role:
		"triagem":
			var waiting := _by_state(["aguardando_classificacao"]).size()
			return "Doutor(a), %s. Já classifiquei %d paciente(s) neste plantão." % [
				"tenho %d aguardando classificação" % waiting if waiting > 0 else "ninguém aguardando classificação agora",
				_by_state(["aguardando_medico", "chamado", "em_consultorio", "observacao", "saindo"]).size() + finished.size()]
		"posto":
			var obs := _by_state(["observacao"]).size()
			return "Pode prescrever no atendimento que a gente administra na hora. %s" % (
				"Temos %d paciente(s) em observação." % obs if obs > 0 else "Sala amarela sem pacientes por enquanto.")
	return ""


# ------------------------------------------------------------------- chegada
func _process(_delta: float) -> void:
	var now := GameState.elapsed_minutes
	if auto_schedule:
		while not schedule.is_empty() and now >= float(schedule[0]["min"]):
			var it: Dictionary = schedule.pop_front()
			spawn_patient(it["caso"])
	for p in patients:
		if is_instance_valid(p):
			p.encounter.tick(now)
	_reception_step()
	_triage_step()
	_alerts_step(now)


func spawn_patient(case_id: String) -> PatientNPC:
	var c := MedicalData.case_by_id(case_id)
	if c.is_empty():
		push_error("Caso não encontrado: %s" % case_id)
		return null
	_ticket += 1
	var letter := "P" if c.get("classificacao_risco") in ["vermelho", "laranja"] else "A"
	var enc := Encounter.new(c, "%s%03d" % [letter, _ticket], c.paciente_ficticio.get("nome", "Paciente"), GameState.elapsed_minutes)
	enc.lab_ready.connect(func(lab_id):
		GameState.notify.emit("Resultado disponível: %s — %s (senha %s). Veja no e-PEP." % [
			MedicalData.exams().get(lab_id, {}).get("nome", lab_id), enc.patient_name, enc.id], "item"))
	var p := PatientNPC.new()
	p.setup_from_case(enc)
	get_parent().add_child(p)
	p.global_position = SPAWN + Vector3(randf_range(-0.4, 0.4), 0, 0)
	p.rotation.y = PI
	patients.append(p)
	var inf: Dictionary = c.get("informante", {})
	if inf.get("tipo") == "acompanhante":
		var comp := CompanionNPC.new()
		var ap: Dictionary = (inf.get("aparencia", {}) as Dictionary).duplicate()
		ap["sexo"] = inf.get("sexo", "F")
		comp.setup_body(ap)
		comp.display_name = inf.get("nome", "Acompanhante")
		comp.name = "Acompanhante_" + enc.id
		comp.leader = p
		comp.walk_speed = 1.15
		get_parent().add_child(comp)
		comp.global_position = SPAWN + Vector3(0.8, 0, 0.3)
		p.companion = comp
	p.state = "fila_recepcao"
	_send_to_reception_queue(p)
	GameState.notify.emit("Chegou um paciente à recepção (senha %s)." % enc.id, "info")
	queue_changed.emit()
	return p


func _send_to_reception_queue(p: PatientNPC) -> void:
	var idx := _by_state(["fila_recepcao"]).find(p)
	var pos: Vector3 = RECEPTION_QUEUE[clampi(idx, 0, RECEPTION_QUEUE.size() - 1)]
	p.go_to(pos, Callable(), PI)


func _reception_step() -> void:
	if _reception_busy != null and is_instance_valid(_reception_busy):
		return
	var q := _by_state(["fila_recepcao"])
	if q.is_empty():
		return
	var p := q[0]
	_reception_busy = p
	p.state = "cadastro"
	p.go_to(RECEPTION, func():
		p.face(PI)
		p.say(p.encounter.case_data.get("queixa_principal", ""))
		if staff.has("recepcao_1"):
			staff["recepcao_1"].body.talk(2.0)
		get_tree().create_timer(CADASTRO_SECONDS).timeout.connect(func():
			if not is_instance_valid(p):
				return
			p.encounter.status = "aguardando_classificacao"
			p.state = "aguardando_classificacao"
			_reception_busy = null
			_seat_in_waiting_room(p)
			for other in _by_state(["fila_recepcao"]):
				_send_to_reception_queue(other)
			queue_changed.emit()), PI)


func _seat_in_waiting_room(p: PatientNPC) -> void:
	var s := builder.free_seat("espera", "longarina", RECEPTION + Vector3(0, 0, 2))
	if s.is_empty():
		p.go_to(Vector3(13.5, 0, 25.2))
	else:
		p.go_sit(s)


# ------------------------------------------------------------- classificação
func _triage_step() -> void:
	if _triage_busy != null and is_instance_valid(_triage_busy):
		return
	var q := _by_state(["aguardando_classificacao"])
	if q.is_empty():
		return
	q.sort_custom(func(a, b): return a.encounter.t_arrival < b.encounter.t_arrival)
	var p := q[0]
	var chair := builder.free_seat("classificacao", "cadeira")
	if chair.is_empty():
		return
	_triage_busy = p
	p.state = "indo_classificacao"
	p.go_sit(chair, func():
		p.state = "classificacao"
		if staff.has("triagem"):
			staff["triagem"].body.talk(3.0)
		get_tree().create_timer(TRIAGE_SECONDS).timeout.connect(func():
			if not is_instance_valid(p):
				return
			p.encounter.record_triage(GameState.elapsed_minutes)
			p.show_risk_band()
			p.state = "aguardando_medico"
			_triage_busy = null
			var risk := p.encounter.risk
			GameState.notify.emit("Classificação: %s — senha %s (%s)." % [p.display_name, p.encounter.id, risk.to_upper()],
				"aviso" if risk in ["vermelho", "laranja"] else "info")
			if risk == "vermelho":
				_send_to_red_room(p)
			else:
				_seat_in_waiting_room(p)
			queue_changed.emit()))


func _send_to_red_room(p: PatientNPC) -> void:
	var bed := builder.free_seat("vermelha", "leito")
	if not bed.is_empty():
		p.state = "chamado"
		p.go_sit(bed, func(): p.state = "observacao")


# ---------------------------------------------------------------- chamada
## Fila médica ordenada por prioridade e chegada.
func medical_queue() -> Array[PatientNPC]:
	var q := _by_state(["aguardando_medico"])
	q.sort_custom(func(a, b):
		var pa: int = MedicalData.PRIORITY.get(a.encounter.risk, 9)
		var pb: int = MedicalData.PRIORITY.get(b.encounter.risk, 9)
		return pa < pb if pa != pb else a.encounter.t_arrival < b.encounter.t_arrival)
	return q


func all_active() -> Array[PatientNPC]:
	var out: Array[PatientNPC] = []
	for p in patients:
		if is_instance_valid(p) and p.state != "saindo":
			out.append(p)
	return out


func patient_in_room(room_id: String) -> PatientNPC:
	for p in patients:
		if is_instance_valid(p) and p.encounter.room_id == room_id and p.state in ["chamado", "em_consultorio"]:
			return p
	return null


## Chama um paciente para o consultório onde está o computador `station`.
func call_patient(p: PatientNPC, station: Node3D) -> String:
	var room := builder.room_at(station.global_position)
	var room_id: String = room.get("id", "")
	if room.get("tipo") != "consultorio":
		return "Use um computador de consultório para chamar pacientes."
	if patient_in_room(room_id) != null:
		return "Já há um paciente neste consultório."
	var chair := builder.free_seat(room_id, "cadeira", station.global_position)
	if chair.is_empty():
		return "Sem cadeira livre para o paciente neste consultório."
	p.state = "chamado"
	p.encounter.t_called = GameState.elapsed_minutes
	p.encounter.room_id = room_id
	p.encounter.status = "chamado"
	p.go_sit(chair, func():
		p.state = "em_consultorio"
		p.encounter.status = "em_atendimento"
		queue_changed.emit())
	if p.companion:
		var cseat := builder.free_seat(room_id, "cadeira", chair["pos"])
		if not cseat.is_empty():
			p.companion.leader = null
			p.companion.go_sit(cseat)
	for panel in get_tree().get_nodes_in_group("equipment"):
		if panel.has_method("show_call"):
			panel.show_call(p.encounter.id, room.get("nome", ""), p.encounter.risk)
	queue_changed.emit()
	return ""


# ----------------------------------------------------------------- desfecho
func finish(p: PatientNPC, dest: String) -> Dictionary:
	var hyg := float(GameState.get_meta("ultima_higiene_maos", -INF))
	var res := p.encounter.finalize(dest, GameState.elapsed_minutes, hyg)
	finished.append(res)
	GameState.register_encounter_result(res)
	if p.companion:
		p.companion.leader = p
	match dest:
		"observacao":
			p.state = "indo_observacao"
			var bed := builder.free_seat("amarela", "leito", p.global_position)
			if bed.is_empty():
				p.state = "observacao"
			else:
				p.go_sit(bed, func(): p.state = "observacao")
		_:
			p.state = "saindo"
			p.encounter.room_id = ""
			p.body.set_expression("neutra" if dest == "alta" else "preocupada")
			p.go_to(EXIT, func(): _despawn(p))
	encounter_finished.emit(p.encounter, res)
	queue_changed.emit()
	return res


## Desfaz conexões que capturam o próprio atendimento (evita ciclo de
## referência e vazamento do Encounter).
func _release(enc: Encounter) -> void:
	for c in enc.lab_ready.get_connections():
		enc.lab_ready.disconnect(c.callable)


func _exit_tree() -> void:
	for p in patients:
		if is_instance_valid(p):
			_release(p.encounter)


func _despawn(p: PatientNPC) -> void:
	_release(p.encounter)
	if p.companion and is_instance_valid(p.companion):
		p.companion.queue_free()
	patients.erase(p)
	p.queue_free()
	queue_changed.emit()


# ------------------------------------------------------------------ alertas
func _alerts_step(now: float) -> void:
	for p in patients:
		if not is_instance_valid(p) or p.state != "aguardando_medico":
			continue
		var enc := p.encounter
		var waited := now - enc.t_triage
		var target: int = MedicalData.WAIT_TARGET.get(enc.risk, 120)
		var key := enc.id + "_espera"
		if enc.risk in ["vermelho", "laranja", "amarelo"] and waited > target and not _alerts.has(key):
			_alerts[key] = true
			GameState.notify.emit("Enfermagem: %s (%s) aguarda há %d min — acima do tempo-alvo." % [p.display_name, enc.risk.to_upper(), roundi(waited)], "aviso")
		var key2 := enc.id + "_piora"
		if enc.physio.value("glasgow") <= 11 and not _alerts.has(key2):
			_alerts[key2] = true
			GameState.notify.emit("ENFERMAGEM: %s está piorando na espera (mais sonolento)! Avalie com prioridade." % p.display_name, "aviso")


func _by_state(states: Array) -> Array[PatientNPC]:
	var out: Array[PatientNPC] = []
	for p in patients:
		if is_instance_valid(p) and p.state in states:
			out.append(p)
	return out
