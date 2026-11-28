extends Node
## Percorre pontos da UPA e salva capturas em docs/screenshots/.
## Uso (precisa de renderização): godot --path . res://tests/screenshot_tour.tscn
## Argumentos opcionais após "--": noite | menu | so=<nome>

const LEVEL := "res://scenes/hospitals/upa_caruaru.tscn"
const OUT := "res://docs/screenshots/"

## nome, posição do olho (x, z), yaw (graus; 0 = norte/-Z), pitch, [portas a abrir]
const SHOTS := [
	["01_fachada", Vector3(10.0, 0, 38.5), 0.0, 4.0, []],
	["02_recepcao_espera", Vector3(14.6, 0, 25.4), -35.0, -6.0, []],
	["03_espera_longarinas", Vector3(4.8, 0, 16.8), 145.0, -10.0, []],
	["04_corredor", Vector3(1.2, 0, 14.5), 90.0, -3.0, ["p_cons1", "p_amarela"]],
	["05_consultorio", Vector3(20.6, 0, 16.6), 140.0, -14.0, ["p_cons1"]],
	["06_classificacao", Vector3(19.5, 0, 16.6), -160.0, -16.0, ["p_classif_corr"]],
	["07_sala_medicacao", Vector3(17.3, 0, 12.5), -30.0, -10.0, ["p_medicacao"]],
	["08_sala_vermelha", Vector3(38.8, 0, 12.3), -35.0, -14.0, ["p_vermelha"]],
	["09_sala_vermelha_carro", Vector3(33.4, 0, 9.4), -70.0, -16.0, ["p_vermelha"]],
	["10_sala_amarela", Vector3(29.4, 0, 12.4), -40.0, -12.0, ["p_amarela"]],
	["11_posto_enfermagem", Vector3(20.0, 0, 15.6), 0.0, -10.0, []],
	["12_entrada_ambulancias", Vector3(50.5, 0, 15.5), -40.0, 0.0, []],
]

var _args := []


func _ready() -> void:
	_args = OS.get_cmdline_user_args()
	get_tree().current_scene = null
	_run.call_deferred()


func _run() -> void:
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(OUT))
	if "menu" in _args and "so_menu" in _args:
		await _shoot_menu()
		get_tree().quit()
		return
	var night := "noite" in _args
	GameState.shift_kind = "noturno" if night else "diurno"
	GameState.shift_start_minute = (19 if night else 7) * 60 + 25
	GameState.shift_running = true
	Settings.graphics_preset = 2
	var level: Node = load(LEVEL).instantiate()
	get_tree().root.add_child(level)
	await _frames(10)
	Settings.apply_global()
	var player: Player = level.player
	player.input_enabled = false
	level.director.auto_schedule = false
	if "fase2" in _args:
		await _shoot_phase2(level)
		get_tree().quit()
		return
	if not night and "menu" in _args:
		# Fundo do menu principal: fachada sem HUD
		level.hud.visible = false
		player.global_position = Vector3(16.5, 0.02, 41.0)
		player.set_look(deg_to_rad(18), deg_to_rad(5))
		await _frames(45)
		var img := get_viewport().get_texture().get_image()
		img.save_png(ProjectSettings.globalize_path("res://assets/textures/ui/menu_fundo.png"))
		level.hud.visible = true
	var only := ""
	for a in _args:
		if String(a).begins_with("so="):
			only = String(a).substr(3)
	for s in SHOTS:
		if only != "" and not String(s[0]).contains(only):
			continue
		if night and not String(s[0]) in ["01_fachada", "08_sala_vermelha", "12_entrada_ambulancias", "04_corredor"]:
			continue
		for d in s[4]:
			level.builder.doors[d].set_open(true, true)
		var p: Vector3 = s[1]
		player.global_position = Vector3(p.x, 0.02, p.z)
		player.velocity = Vector3.ZERO
		player.set_look(deg_to_rad(-float(s[2])), deg_to_rad(float(s[3])))
		await _frames(45)
		var name: String = s[0] + ("_noite" if night else "")
		_save(name)
	if not night and only == "":
		await _shoot_ui(level)
	if "menu" in _args:
		level.queue_free()
		await _frames(2)
		await _shoot_menu()
	get_tree().quit()


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame
	await RenderingServer.frame_post_draw


func _save(name: String) -> void:
	var img := get_viewport().get_texture().get_image()
	img.save_png(ProjectSettings.globalize_path(OUT + name + ".png"))
	print("captura: ", name)


func _shoot_menu() -> void:
	var menu: Node = load("res://scenes/ui/main_menu.tscn").instantiate()
	get_tree().root.add_child(menu)
	await _frames(20)
	_save("00_menu_principal")
	menu.call("_open_new_shift")
	await _frames(10)
	_save("00b_menu_novo_plantao")
	menu.queue_free()
	await _frames(2)


func _shoot_ui(level: Node) -> void:
	var hud: HUD = level.hud
	var player: Player = level.player
	# Mapa
	player.global_position = Vector3(22.0, 0.02, 14.5)
	await _frames(10)
	hud._toggle_panel(hud._map)
	await _frames(10)
	_save("13_hud_mapa")
	hud._toggle_panel(hud._map)
	hud._toggle_panel(hud._phone)
	await _frames(10)
	_save("14_hud_celular")
	hud._toggle_panel(hud._phone)
	# e-PEP
	var pc: Node3D = level.builder.find_prop("pc_consultorio_1")
	pc.interact(player)
	await get_tree().create_timer(0.8).timeout
	await _frames(10)
	_save("15_epep_prontuario")
	player.stand_up()
	await get_tree().create_timer(0.6).timeout
	# Desfibrilador ligado e carregado
	var df: Node3D = level.builder.find_prop("desfibrilador_vermelha")
	level.builder.doors["p_vermelha"].set_open(true, true)
	player.global_position = Vector3(31.75, 0.02, 7.9)
	player.set_look(deg_to_rad(90), deg_to_rad(-38))
	df.use(player)
	df.use(player)
	await get_tree().create_timer(2.4).timeout
	await _frames(20)
	player._refresh_focus(true)
	await _frames(5)
	_save("16_desfibrilador_pronto")
	# Monitor em close
	player.global_position = Vector3(33.7, 0.02, 5.1)
	player.set_look(0.0, deg_to_rad(-14))
	await _frames(30)
	_save("17_monitor_multiparametrico")



## Capturas da Fase 2: pacientes, equipe, atendimento e avaliação.
func _shoot_phase2(level: Node) -> void:
	var b: UPABuilder = level.builder
	var dir: PatientDirector = level.director
	var player: Player = level.player
	var hud: HUD = level.hud
	await _frames(20)   # equipe posicionada
	var asma := dir.spawn_patient("asma_moderada_adulto_01")
	var hipo := dir.spawn_patient("hipoglicemia_idoso_01")
	var ge := dir.spawn_patient("gastroenterite_desidratacao_leve_01")
	await _frames(2)
	for p in [asma, hipo, ge]:
		p.stop()
	# Espera: asma e hipoglicemia sentados na longarina, já classificados
	for p in [asma, hipo]:
		p.encounter.record_triage(GameState.elapsed_minutes)
		p.show_risk_band()
		p.state = "aguardando_medico"
		p.sit_on(b.free_seat("espera", "longarina", Vector3(10, 0, 21)))
	hipo.companion.stop()
	hipo.companion.global_position = hipo.global_position + Vector3(0.6, 0, -0.5)
	hipo.companion.rotation.y = PI
	# GE no consultório 1
	ge.encounter.record_triage(GameState.elapsed_minutes)
	ge.show_risk_band()
	ge.state = "em_consultorio"
	ge.encounter.room_id = "consultorio_1"
	ge.sit_on(b.free_seat("consultorio_1", "cadeira", Vector3(21.5, 0, 20)))
	for d in b.doors.values():
		d.set_open(true, true)
	player.global_position = Vector3(14.8, 0.02, 25.2)
	player.set_look(deg_to_rad(40), deg_to_rad(-8))
	await _frames(40)
	_save("18_espera_pacientes_equipe")
	player.global_position = Vector3(12.5, 0.02, 21.0)
	player.set_look(deg_to_rad(-20), deg_to_rad(-12))
	await _frames(30)
	_save("19_recepcao_equipe")
	player.global_position = Vector3(19.3, 0.02, 16.9)
	player.set_look(deg_to_rad(160), deg_to_rad(-15))
	await _frames(30)
	_save("20_classificacao_enfermeira")
	# Médico no consultório, de frente para o paciente
	player.global_position = Vector3(21.5, 0.02, 21.05)
	player.set_look(0.0, deg_to_rad(-14))
	await _frames(30)
	player._refresh_focus(true)
	await _frames(5)
	_save("21_consultorio_paciente")
	# Atendimento: conversa, exame, prescrição
	GameState.set_meta("ultima_higiene_maos", GameState.elapsed_minutes)
	ge.interact(player)
	var cp: ConsultPanel = hud._consult
	for q in ["O que trouxe você aqui hoje?", "Quando começou?", "Tem sangue nas fezes?", "Teve febre?",
			"Está urinando normal?", "Tem alergia a algum remédio?"]:
		cp._input.text = q
		await cp._ask()
	await _frames(15)
	_save("22_atendimento_conversa")
	cp._tabs.current_tab = 1
	for a in ["inspecao", "pressao_arterial", "palpacao_abdominal", "perfusao"]:
		cp._examine(a)
	await _frames(15)
	_save("23_atendimento_exame_fisico")
	cp._hyp_list.select(cp._hyp_ids.find("gastroenterite"))
	cp._save_hypotheses()
	cp._rx_list.select(cp._rx_ids.find("hidratacao_oral"))
	cp._prescribe()
	cp._rx_list.select(cp._rx_ids.find("antiemetico"))
	cp._prescribe()
	cp._tabs.current_tab = 4
	await _frames(15)
	_save("24_atendimento_prescricao")
	GameState.elapsed_minutes += 25.0
	await _frames(3)
	cp._examine("pressao_arterial")
	cp._examine("perfusao")
	cp._dest_buttons["alta"].button_pressed = true
	cp._finalize()
	await _frames(20)
	_save("25_avaliacao_atendimento")
	hud._feedback.visible = false
	hud._end_modal()
	# e-PEP com fila
	var pc: Node3D = b.find_prop("pc_consultorio_1")
	player.global_position = Vector3(21.5, 0.02, 21.0)
	pc.interact(player)
	await get_tree().create_timer(0.8).timeout
	await _frames(15)
	_save("26_epep_fila")
	player.stand_up()
	await get_tree().create_timer(0.6).timeout
	# Observação na sala amarela
	hipo.release_seat()
	hipo.state = "observacao"
	hipo.sit_on(b.free_seat("amarela", "leito", Vector3(25, 0, 6)))
	hipo.companion.leader = null
	hipo.companion.stop()
	hipo.companion.global_position = hipo.global_position + Vector3(0.9, 0, 0.8)
	hipo.companion.rotation.y = PI
	player.global_position = Vector3(27.5, 0.02, 11.0)
	player.set_look(deg_to_rad(25), deg_to_rad(-16))
	await _frames(40)
	_save("27_sala_amarela_observacao")
