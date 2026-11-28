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
	await _t("fluxo: menu → plantão → menu", _test_scene_flow)
	_finish()


# ------------------------------------------------------------------ infra
func _t(name: String, fn: Callable) -> void:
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
