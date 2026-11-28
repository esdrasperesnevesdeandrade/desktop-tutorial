extends Node
## Executor de testes automatizados do Plantão PE.
## Uso: godot --headless --path . res://tests/test_runner.tscn
## Resultado: saída no terminal + tests/results/ultimo_resultado.json
## Código de saída 0 = todos aprovados, 1 = alguma falha.

const LEVEL := "res://scenes/hospitals/upa_caruaru.tscn"

var results: Array[Dictionary] = []
var _current := ""
var _fails_in_test := 0
var level: Node
var builder: UPABuilder
var player: Player


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	get_tree().current_scene = null   # o executor sobrevive às trocas de cena
	_run.call_deferred()


func _run() -> void:
	print("\n===== Plantão PE — testes automatizados =====")
	var mt = preload("res://tests/medical_tests.gd").new(self)
	await _t("médico: casos clínicos válidos e PENDENTES", mt.test_cases_valid)
	await _t("médico: interpretador offline de perguntas", mt.test_dialogue)
	await _t("médico: provedor de IA opcional (formato e desligado por padrão)", mt.test_llm_parse)
	await _t("médico: fisiologia — asma", mt.test_physiology_asthma)
	await _t("médico: fisiologia — hipoglicemia", mt.test_physiology_hypoglycemia)
	await _t("médico: avaliação de atendimento ideal", mt.test_evaluation_ideal)
	await _t("médico: avaliação de atendimento inadequado", mt.test_evaluation_poor)
	await _t("médico: alternativas justificáveis e exames neutros", mt.test_evaluation_alternatives)
	await _t("médico: tempos e resultados de exames", mt.test_labs_timing)
	await _t("dados: planta e biblioteca válidas", _test_data)
	await _t("cenas: todas as .tscn carregam", _test_scenes_load)
	await _t("upa: construção sem avisos", _test_build)
	await _t("upa: nenhum nó órfão após a construção", _test_orphans)
	await _t("upa: salas obrigatórias da Fase 1", _test_rooms)
	await _t("portas: abrir e fechar", _test_door_toggle)
	await _t("física: jogador não atravessa parede", _test_wall_collision)
	await _t("física: porta fechada bloqueia, aberta permite passar", _test_door_blocks)
	await _t("física: jogador não atravessa móveis", _test_furniture_collision)
	await _t("movimento: caminhar até a sala vermelha", _test_walk_red_room)
	await _t("interação: raio detecta monitor e liga/desliga", _test_interaction_monitor)
	await _t("equipamento: máquina de estados do desfibrilador", _test_defibrillator)
	await _t("equipamento: coletar estetoscópio", _test_pickup)
	await _t("computador: sentar, abrir e-PEP e levantar", _test_computer)
	await _t("relógio: avança e pausa", _test_clock)
	await _t("navegação: caminho da entrada até a sala vermelha", _test_navigation)
	await _t("configurações: 4 predefinições gráficas", _test_presets)
	await _t("hud: inventário, mapa e celular", _test_hud_panels)
	await _t("hud: rajada de avisos não trava (regressão)", _test_toast_burst)
	await _t("npc: fluxo do paciente até o consultório", _test_patient_flow)
	await _t("npc: fila médica por prioridade", _test_priority_queue)
	await _t("npc: agenda automática com 3 pacientes simultâneos", _test_auto_schedule)
	await _t("atendimento: ponta a ponta pela interface (asma)", _test_consult_e2e)
	await _t("e-PEP: fila, chamada e documento exportado", _test_pep_docs)
	await _t("fluxo: menu → plantão → menu", _test_scene_flow)
	_finish()


# ------------------------------------------------------------------ infra
func _t(name: String, fn: Callable) -> void:
	var filt := ""
	for a in OS.get_cmdline_user_args():
		if String(a).begins_with("so="):
			filt = String(a).substr(3)
	if filt != "":
		var hit := false
		for f in filt.split(","):
			if name.contains(f):
				hit = true
		if not hit:
			return
	_current = name
	_fails_in_test = 0
	var t0 := Time.get_ticks_msec()
	var msgs: Array[String] = []
	set_meta("msgs", msgs)
	await fn.call()
	var ok := _fails_in_test == 0
	results.append({"teste": name, "aprovado": ok, "ms": Time.get_ticks_msec() - t0, "detalhes": msgs})
	print("%s  %s  (%d ms)" % ["[OK]  " if ok else "[FALHA]", name, Time.get_ticks_msec() - t0])
	for m in msgs:
		print("        - " + m)


func check(cond: bool, msg: String) -> bool:
	if not cond:
		_fails_in_test += 1
		(get_meta("msgs") as Array).append("FALHOU: " + msg)
	return cond


func note(msg: String) -> void:
	(get_meta("msgs") as Array).append(msg)


func frames(n: int) -> void:
	for i in n:
		await get_tree().physics_frame


func seconds(s: float) -> void:
	await get_tree().create_timer(s, true, true).timeout


func _finish() -> void:
	var passed := results.filter(func(r): return r.aprovado).size()
	print("===== %d/%d testes aprovados =====\n" % [passed, results.size()])
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path("res://tests/results"))
	var f := FileAccess.open("res://tests/results/ultimo_resultado.json", FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify({"data": Time.get_datetime_string_from_system(), "godot": Engine.get_version_info().string,
			"aprovados": passed, "total": results.size(), "resultados": results}, "  "))
	GameState.quit_game(0 if passed == results.size() else 1)


func _ensure_level() -> void:
	if is_instance_valid(level):
		return
	GameState.shift_kind = "diurno"
	GameState.shift_running = true
	level = load(LEVEL).instantiate()
	get_tree().root.add_child(level)
	level.director.auto_schedule = false   # testes controlam as chegadas
	await frames(3)
	builder = level.builder
	player = level.player


func _place(pos: Vector3, yaw_deg: float, pitch_deg := 0.0) -> void:
	player.global_position = pos
	player.velocity = Vector3.ZERO
	player.set_look(deg_to_rad(yaw_deg), deg_to_rad(pitch_deg))
	await frames(2)


func _walk(action: String, secs: float) -> void:
	Input.action_press(action)
	await seconds(secs)
	Input.action_release(action)
	await frames(4)


# ------------------------------------------------------------------ testes
func _test_data() -> void:
	var lay = JSON.parse_string(FileAccess.get_file_as_string("res://data/upas/layouts/caruaru_estadual.json"))
	var lib = JSON.parse_string(FileAccess.get_file_as_string("res://data/equipment/equipment_library.json"))
	check(lay is Dictionary, "planta JSON inválida")
	check(lib is Dictionary, "biblioteca JSON inválida")
	if not (lay is Dictionary and lib is Dictionary):
		return
	var models: Dictionary = lib["modelos"]
	for id in models:
		check(ResourceLoader.exists(models[id]["arquivo"]), "modelo ausente: %s" % models[id]["arquivo"])
	var objs: Array = lay["objetos"] + lay["exterior"]["objetos"]
	for o in objs:
		check(models.has(o["m"]), "objeto da planta sem modelo: %s" % o["m"])
	# Salas não podem se sobrepor
	var rects := []
	for r in lay["salas"]:
		var a: Array = r["r"]
		rects.append([r["id"], Rect2(a[0], a[1], a[2] - a[0], a[3] - a[1])])
	for i in rects.size():
		for j in range(i + 1, rects.size()):
			var inter: Rect2 = rects[i][1].intersection(rects[j][1])
			check(inter.get_area() < 0.001, "salas sobrepostas: %s e %s" % [rects[i][0], rects[j][0]])
	note("%d salas, %d portas, %d janelas, %d objetos, %d modelos" % [lay["salas"].size(), lay["portas"].size(),
		lay["janelas"].size(), objs.size(), models.size()])


func _test_scenes_load() -> void:
	var paths := []
	_collect("res://scenes", ".tscn", paths)
	for p in paths:
		var s = load(p)
		check(s is PackedScene, "não carregou: %s" % p)
	var menu: Node = load("res://scenes/ui/main_menu.tscn").instantiate()
	get_tree().root.add_child(menu)
	await frames(2)
	check(menu.find_child("BotaoNovoPlantao", true, false) != null, "menu sem botão Novo Plantão")
	menu.queue_free()
	await frames(1)
	note("%d cenas" % paths.size())


func _collect(dir: String, ext: String, out: Array) -> void:
	var d := DirAccess.open(dir)
	if d == null:
		return
	for f in d.get_files():
		if f.ends_with(ext):
			out.append(dir.path_join(f))
	for sub in d.get_directories():
		_collect(dir.path_join(sub), ext, out)


func _test_build() -> void:
	await _ensure_level()
	check(builder != null and not builder.layout.is_empty(), "construtor não inicializou")
	check(builder.warnings.is_empty(), "avisos: %s" % ", ".join(builder.warnings))
	check(builder.doors.size() == 21, "esperado 21 portas, obtido %d" % builder.doors.size())
	check(builder.props.size() >= 140, "poucos objetos: %d" % builder.props.size())
	note("estatísticas: %s" % str(builder.stats))


func _test_orphans() -> void:
	await _ensure_level()
	await frames(2)
	var orphans := int(Performance.get_monitor(Performance.OBJECT_ORPHAN_NODE_COUNT))
	check(orphans == 0, "%d nós órfãos (criados e nunca adicionados à árvore)" % orphans)


func _test_rooms() -> void:
	await _ensure_level()
	for id in ["espera", "corredor", "classificacao", "consultorio_1", "medicacao", "vermelha", "amarela"]:
		check(builder.rooms.has(id), "sala ausente: %s" % id)
	check(builder.find_prop("desfibrilador_vermelha") != null, "desfibrilador da sala vermelha ausente")
	check(builder.find_prop("pc_consultorio_1") != null, "computador do consultório 1 ausente")


func _test_door_toggle() -> void:
	await _ensure_level()
	var d: Door = builder.doors["p_cons1"]
	check(not d.is_open, "porta deveria iniciar fechada")
	d.interact(player)
	await seconds(0.9)
	check(d.is_open, "porta não abriu")
	var leaf: Node3D = d.get_child(0)
	check(absf(leaf.rotation.y) > deg_to_rad(80), "folha não girou (%.2f rad)" % leaf.rotation.y)
	d.interact(player)
	await seconds(0.9)
	check(not d.is_open and absf(leaf.rotation.y) < 0.01, "porta não fechou")


func _test_wall_collision() -> void:
	await _ensure_level()
	# Corredor, de frente para a parede norte da sala amarela (z = 13)
	await _place(Vector3(23.5, 0.05, 14.6), 0)
	await _walk("mover_frente", 2.0)
	var z := player.global_position.z
	check(z > 13.0 + 0.075 + 0.25, "atravessou a parede (z=%.3f)" % z)
	check(builder.room_at(player.global_position).get("id", "") == "corredor", "saiu do corredor")
	note("parou em z=%.3f (face da parede em 13.075)" % z)


func _test_door_blocks() -> void:
	await _ensure_level()
	var d: Door = builder.doors["p_cons1"]
	d.set_open(false, true)
	await frames(2)
	await _place(Vector3(22.0, 0.05, 14.6), 180)   # olhando para +Z (sul)
	await _walk("mover_frente", 2.0)
	check(player.global_position.z < 16.0, "atravessou porta fechada (z=%.3f)" % player.global_position.z)
	d.set_open(true, true)
	await frames(3)
	await _walk("mover_frente", 1.6)
	var room: String = builder.room_at(player.global_position).get("id", "")
	check(room == "consultorio_1", "não entrou no consultório (sala=%s, z=%.2f)" % [room, player.global_position.z])
	await frames(14)
	check(GameState.current_room_id == "consultorio_1", "HUD/estado não registrou a sala (%s)" % GameState.current_room_id)


func _test_furniture_collision() -> void:
	await _ensure_level()
	# Balcão da recepção em (10, 18.9); jogador ao sul, andando para o norte.
	await _place(Vector3(10.0, 0.05, 20.6), 0)
	await _walk("mover_frente", 1.8)
	check(player.global_position.z > 19.3, "atravessou o balcão (z=%.3f)" % player.global_position.z)


func _test_walk_red_room() -> void:
	await _ensure_level()
	var d: Door = builder.doors["p_vermelha"]
	await _place(Vector3(35.0, 0.05, 15.0), 0)
	d.interact(player)
	await seconds(0.9)
	await _walk("mover_frente", 2.2)
	var room: String = builder.room_at(player.global_position).get("id", "")
	check(room == "vermelha", "não chegou à sala vermelha (sala=%s)" % room)


func _test_interaction_monitor() -> void:
	await _ensure_level()
	var mon := builder.find_prop("monitor_vermelha_1")
	check(mon != null, "monitor não encontrado")
	if mon == null:
		return
	await _place(Vector3(33.7, 0.05, 5.35), 0, -18)
	await frames(3)
	player._refresh_focus(true)
	check(player.focused == mon, "raio não focou o monitor (focou %s)" % [player.focused])
	var was: bool = mon.powered
	mon.use(player)
	check(mon.powered != was, "F não alternou o monitor")
	mon.use(player)


func _test_defibrillator() -> void:
	await _ensure_level()
	var df := builder.find_prop("desfibrilador_vermelha")
	check(df != null, "desfibrilador não encontrado")
	if df == null:
		return
	check(df.state == 0, "estado inicial deveria ser DESLIGADO")
	df.use(player)
	check(df.state == 1, "não ligou")
	df.use(player)
	check(df.state == 2, "não começou a carregar")
	await seconds(2.5)
	check(df.state == 3, "não ficou PRONTO após carga")
	df.use(player)
	check(df.state == 1 and df.shocks == 1, "choque não aplicado")
	df.interact(player)
	check(df.state == 0, "E não desligou o aparelho")


func _test_pickup() -> void:
	await _ensure_level()
	var steth: Interactable = null
	for p in builder.props:
		if p is Interactable and p.item_id == "estetoscopio":
			steth = p
	check(steth != null, "estetoscópio não encontrado")
	if steth == null:
		return
	steth.interact(player)
	check(GameState.has_item("estetoscopio"), "não entrou no inventário")
	check(not steth.visible, "item continuou visível")


func _test_computer() -> void:
	await _ensure_level()
	var pc := builder.find_prop("pc_consultorio_1")
	await _place(Vector3(21.5, 0.05, 21.0), 0)
	pc.interact(player)
	await seconds(0.8)
	check(player.sitting_at == pc, "jogador não sentou")
	var pep: Control = level.hud._pep
	check(pep != null and pep.visible, "e-PEP não abriu")
	player.stand_up()
	await seconds(0.6)
	check(player.sitting_at == null, "jogador não levantou")
	check(not GameState.player_busy, "jogador continuou ocupado")


func _test_clock() -> void:
	await _ensure_level()
	var old_scale := GameState.time_scale
	GameState.time_scale = 60.0
	var m0 := GameState.elapsed_minutes
	await seconds(1.0)
	var adv := GameState.elapsed_minutes - m0
	check(adv > 40.0 and adv < 90.0, "avanço inesperado: %.1f min" % adv)
	check(GameState.clock_text().length() == 5, "formato do relógio: %s" % GameState.clock_text())
	get_tree().paused = true
	var m1 := GameState.elapsed_minutes
	await seconds(0.5)
	check(is_equal_approx(GameState.elapsed_minutes, m1), "relógio avançou pausado")
	get_tree().paused = false
	GameState.time_scale = old_scale
	note("relógio: %s (%s)" % [GameState.clock_text(), GameState.remaining_text()])


func _test_navigation() -> void:
	await _ensure_level()
	for d in builder.doors.values():
		d.set_open(true, true)
	await frames(4)
	var map := player.get_world_3d().navigation_map
	var from := NavigationServer3D.map_get_closest_point(map, Vector3(10, 0, 30))
	var to := NavigationServer3D.map_get_closest_point(map, builder.room_center("vermelha"))
	var path := NavigationServer3D.map_get_path(map, from, to, true)
	check(path.size() > 1, "sem caminho")
	if path.size() > 1:
		check(path[-1].distance_to(to) < 0.5, "caminho não chega ao destino")
		var length := 0.0
		for i in range(1, path.size()):
			length += path[i].distance_to(path[i - 1])
		note("caminho com %d pontos, %.1f m; polígonos na malha: %s" % [path.size(), length, builder.stats.get("nav_poligonos")])


func _test_presets() -> void:
	await _ensure_level()
	var env: Environment = level.env.environment
	for p in 4:
		Settings.set_preset(p)
		await frames(1)
		check(env.sdfgi_enabled == (p == 3), "SDFGI incorreto no preset %d" % p)
		check(env.ssao_enabled == (p >= 1), "SSAO incorreto no preset %d" % p)
	Settings.set_preset(2)


func _test_hud_panels() -> void:
	await _ensure_level()
	var hud: HUD = level.hud
	for action in ["inventario", "mapa", "celular"]:
		var ev := InputEventAction.new()
		ev.action = action
		ev.pressed = true
		hud._unhandled_input(ev)
		await frames(1)
		check(hud._open_panel != null and hud._open_panel.visible, "painel %s não abriu" % action)
		hud._unhandled_input(ev)
		await frames(1)
		check(hud._open_panel == null, "painel %s não fechou" % action)
	var esc := InputEventAction.new()
	esc.action = "menu"
	esc.pressed = true
	hud._unhandled_input(esc)
	check(get_tree().paused and hud.is_paused(), "ESC não pausou")
	hud._unhandled_input(esc)
	check(not get_tree().paused, "ESC não despausou")


func _wait_state(p: Node, states: Array, timeout_s: float) -> bool:
	var t := 0.0
	while t < timeout_s:
		if is_instance_valid(p) and p.state in states:
			return true
		await seconds(0.25)
		t += 0.25
	return false


func _test_patient_flow() -> void:
	await _ensure_level()
	for d in builder.doors.values():
		d.set_open(false, true)
	var dir: PatientDirector = level.director
	Engine.time_scale = 3.0
	var t0 := Time.get_ticks_msec()
	var p := dir.spawn_patient("gastroenterite_desidratacao_leve_01")
	check(p != null, "paciente não criado")
	if p == null:
		Engine.time_scale = 1.0
		return
	var ok := await _wait_state(p, ["aguardando_classificacao", "indo_classificacao", "classificacao", "aguardando_medico"], 40.0)
	check(ok, "não concluiu o cadastro na recepção (estado=%s, pos=%s)" % [p.state, p.global_position])
	ok = await _wait_state(p, ["aguardando_medico"], 60.0)
	check(ok, "não foi classificado (estado=%s, pos=%s)" % [p.state, p.global_position])
	check(p.encounter.vitals_log.size() >= 1, "classificação sem sinais vitais registrados")
	var pc := builder.find_prop("pc_consultorio_1")
	var msg := dir.call_patient(p, pc)
	check(msg == "", "chamada recusada: %s" % msg)
	ok = await _wait_state(p, ["em_consultorio"], 60.0)
	check(ok, "não chegou ao consultório (estado=%s, pos=%s)" % [p.state, p.global_position])
	var room: String = builder.room_at(p.global_position).get("id", "")
	check(room == "consultorio_1", "sentou fora do consultório (%s)" % room)
	note("fluxo completo em %.1f s reais (escala 3×)" % ((Time.get_ticks_msec() - t0) / 1000.0))
	# Desfecho: alta → sai da unidade
	var res := dir.finish(p, "alta")
	check(res.has("pontuacao"), "avaliação não gerada")
	ok = await _wait_state(p, ["__nunca__"], 1.0)
	var gone := false
	var t := 0.0
	while t < 60.0:
		if not is_instance_valid(p):
			gone = true
			break
		await seconds(0.5)
		t += 0.5
	check(gone, "paciente de alta não saiu da unidade")
	Engine.time_scale = 1.0


func _test_priority_queue() -> void:
	await _ensure_level()
	var dir: PatientDirector = level.director
	var a := dir.spawn_patient("gastroenterite_desidratacao_leve_01")
	var b := dir.spawn_patient("hipoglicemia_idoso_01")
	await frames(2)
	for p in [a, b]:
		p.encounter.record_triage(GameState.elapsed_minutes)
		p.state = "aguardando_medico"
	var q := dir.medical_queue()
	check(q.size() >= 2 and q[0] == b, "paciente LARANJA deveria ser o primeiro da fila")
	check(b.companion != null, "caso com acompanhante sem acompanhante")
	for p in [a, b]:
		dir._despawn(p)
	await frames(2)


func _bring_to_consult(case_id: String) -> PatientNPC:
	var dir: PatientDirector = level.director
	Engine.time_scale = 3.0
	var p := dir.spawn_patient(case_id)
	await _wait_state(p, ["aguardando_medico"], 90.0)
	var msg := dir.call_patient(p, builder.find_prop("pc_consultorio_1"))
	check(msg == "", "chamada: %s" % msg)
	await _wait_state(p, ["em_consultorio"], 60.0)
	Engine.time_scale = 1.0
	return p


func _test_consult_e2e() -> void:
	await _ensure_level()
	for d in builder.doors.values():
		d.set_open(false, true)
	var p := await _bring_to_consult("asma_moderada_adulto_01")
	check(p.state == "em_consultorio", "paciente não está no consultório (%s)" % p.state)
	await _place(Vector3(21.5, 0.05, 20.6), 180)
	# higiene das mãos e itens
	for prop in builder.props:
		if prop is Interactable and prop.item_id in ["estetoscopio", "oximetro"] and prop.visible:
			prop.interact(player)
	var hud: HUD = level.hud
	p.interact(player)
	await frames(2)
	var cp: ConsultPanel = hud._consult
	check(cp != null and cp.visible, "tela de atendimento não abriu")
	if cp == null:
		return
	check(GameState.player_busy, "jogador deveria ficar ocupado durante o atendimento")
	GameState.set_meta("ultima_higiene_maos", GameState.elapsed_minutes)
	for q in ["O que aconteceu?", "Quando começou?", "Teve alguma coisa que desencadeou?", "Quando usou a bombinha pela última vez?",
			"Tem alergia a algum remédio?", "Já teve crise assim antes?"]:
		cp._input.text = q
		await cp._ask()
	check(cp.enc.questions.size() == 6, "perguntas não registradas (%d)" % cp.enc.questions.size())
	check(cp._chat.get_parsed_text().contains("poeira"), "resposta do caso não apareceu na conversa")
	for a in ["inspecao", "ausculta_pulmonar", "saturacao", "frequencia_respiratoria"]:
		cp._examine(a)
	check(cp._exam_log.get_parsed_text().contains("sibilos"), "achado de ausculta não exibido")
	var hidx := cp._hyp_ids.find("asma_exacerbacao")
	cp._hyp_list.select(hidx)
	cp._save_hypotheses()
	for item in ["oxigenio", "broncodilatador_inalatorio", "corticoide_sistemico"]:
		cp._rx_list.select(cp._rx_ids.find(item))
		cp._prescribe()
	check(cp.enc.prescriptions.size() == 3, "prescrições não registradas")
	GameState.elapsed_minutes += 20.0      # aguarda a resposta ao tratamento
	await frames(3)
	cp._examine("ausculta_pulmonar")
	cp._examine("saturacao")
	check(cp.enc.physio.improved(), "paciente deveria ter melhorado")
	cp._dest_buttons["alta"].button_pressed = true
	cp._finalize()
	await frames(3)
	var fb: FeedbackPanel = hud._feedback
	check(fb != null and fb.visible, "feedback não exibido")
	var res: Dictionary = cp.enc.evaluation
	check(res.get("pontuacao", 0) >= 85, "atendimento correto deveria pontuar ≥ 85 (%s; revisar: %s)" % [res.get("pontuacao"), "; ".join(res.get("revisar", []))])
	note("pontuação: %s (%s) · revisar: %s" % [res.get("pontuacao"), res.get("conceito"), "; ".join(res.get("revisar", []))])
	check(GameState.shift_results.size() >= 1, "resultado não registrado no plantão")
	fb.closed.emit()
	fb.visible = false
	await frames(2)
	check(not GameState.player_busy, "jogador continuou ocupado após o feedback")
	check(await _wait_state(p, ["saindo"], 2.0), "paciente de alta deveria estar saindo")


func _test_pep_docs() -> void:
	await _ensure_level()
	var dir: PatientDirector = level.director
	var p := dir.spawn_patient("gastroenterite_desidratacao_leve_01")
	p.encounter.record_triage(GameState.elapsed_minutes)
	p.state = "aguardando_medico"
	var pc := builder.find_prop("pc_consultorio_2")
	if pc == null:
		for prop in builder.props:
			if prop is Interactable and prop.item_id == "mesa_computador" and builder.room_at(prop.global_position).get("id") == "consultorio_2":
				pc = prop
	await _place(pc.global_position + Vector3(0, 0, 1.0), 0)
	pc.interact(player)
	await seconds(0.8)
	var pep = level.hud._pep
	check(pep != null and pep.visible, "e-PEP não abriu")
	pep._refresh_all()
	await frames(2)
	var found_call := false
	for row in pep._queue_box.get_children():
		for c in row.get_children():
			if c is Button and c.text == "Chamar" and not c.disabled:
				found_call = true
	check(found_call, "botão Chamar ausente/desabilitado na fila")
	var txt: String = pep.doc_text("Receituário", p.encounter)
	check(txt.contains("SIMULAÇÃO — SEM VALIDADE CLÍNICA") and txt.contains("SIM-0000/PE"), "documento sem marca de simulação/CRM fictício")
	check(txt.contains(p.encounter.patient_name), "documento sem paciente")
	var before := DirAccess.get_files_at("user://documentos").size() if DirAccess.dir_exists_absolute("user://documentos") else 0
	pep._export_doc()
	var after := DirAccess.get_files_at("user://documentos").size()
	check(after == before + 1, "documento não exportado")
	player.stand_up()
	await seconds(0.6)
	dir._despawn(p)
	await frames(2)


func _test_toast_burst() -> void:
	await _ensure_level()
	var hud: HUD = level.hud
	for i in 12:
		hud.toast("aviso %d" % i, "info")
	check(hud._toasts.get_child_count() <= 4, "mais de 4 avisos visíveis")
	await frames(2)


func _test_auto_schedule() -> void:
	await _ensure_level()
	var dir: PatientDirector = level.director
	for p in dir.patients.duplicate():
		if is_instance_valid(p):
			dir._despawn(p)
	await frames(2)
	dir.schedule = [{"caso": "gastroenterite_desidratacao_leve_01", "min": GameState.elapsed_minutes + 0.5},
		{"caso": "asma_moderada_adulto_01", "min": GameState.elapsed_minutes + 1.0},
		{"caso": "hipoglicemia_idoso_01", "min": GameState.elapsed_minutes + 1.5}]
	dir.auto_schedule = true
	Engine.time_scale = 3.0
	var t := 0.0
	var done := false
	while t < 150.0:
		await seconds(1.0)
		t += 1.0
		var n := 0
		for p in dir.patients:
			if is_instance_valid(p) and p.state == "aguardando_medico":
				n += 1
		if n == 3 and dir.patients.size() == 3:
			done = true
			break
	var t2 := 0.0
	while t2 < 40.0:
		var seated := 0
		for p in dir.patients:
			if is_instance_valid(p) and not p.seat.is_empty():
				seated += 1
		if seated == dir.patients.size():
			break
		await seconds(1.0)
		t2 += 1.0
	Engine.time_scale = 1.0
	dir.auto_schedule = false
	var states := PackedStringArray()
	for p in dir.patients:
		states.append("%s=%s" % [p.encounter.id, p.state])
	check(done, "nem todos chegaram à espera médica: %s" % ", ".join(states))
	for p in dir.patients:
		check(p.encounter.t_triage >= 0, "%s sem classificação" % p.encounter.id)
		check(builder.room_at(p.global_position).get("id", "") == "espera", "%s fora da sala de espera" % p.encounter.id)
	var q := dir.medical_queue()
	check(q.size() == 3 and q[0].encounter.risk == "laranja", "ordem da fila incorreta")
	note("3 pacientes acolhidos e classificados em %.0f s reais (escala 3×)" % t)
	for p in dir.patients.duplicate():
		dir._despawn(p)
	await frames(2)


func _test_scene_flow() -> void:
	if is_instance_valid(level):
		level.queue_free()
		await frames(2)
	GameState.return_to_main_menu()
	await frames(5)
	var cs := get_tree().current_scene
	check(cs != null and cs.scene_file_path == GameState.MAIN_MENU, "não voltou ao menu")
	GameState.start_new_shift("noturno", GameState.Mode.PLANTONISTA)
	var t := 0.0
	while t < 25.0:
		await seconds(0.25)
		t += 0.25
		cs = get_tree().current_scene
		if cs and cs.scene_file_path == LEVEL:
			break
	check(cs != null and cs.scene_file_path == LEVEL, "plantão não carregou")
	check(GameState.clock_text() == "19:00" or GameState.clock_text().begins_with("19:"), "plantão noturno deveria começar 19:00")
	note("cena carregada em %.1f s" % t)
	GameState.return_to_main_menu()
	await frames(5)
	cs = get_tree().current_scene
	check(cs != null and cs.scene_file_path == GameState.MAIN_MENU, "não retornou ao menu principal")
