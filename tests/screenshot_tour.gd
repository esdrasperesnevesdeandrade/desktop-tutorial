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
