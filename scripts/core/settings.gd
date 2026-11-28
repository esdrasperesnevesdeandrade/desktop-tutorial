extends Node
## Configurações persistentes do jogador (gráficos, controles, áudio).
## Salvas em user://settings.cfg. Aplicadas a cada WorldEnvironment/luz
## registrado nos grupos "world_env", "sun" e "room_light".

signal changed

const PATH := "user://settings.cfg"
const PRESETS := ["Baixa", "Média", "Alta", "Ultra"]

var graphics_preset: int = 2
var mouse_sensitivity: float = 0.0022
var fov: float = 75.0
var head_bob: bool = false          ## desligado por padrão (conforto)
var master_volume: float = 0.8
var fullscreen: bool = false
var show_fps: bool = false


func _ready() -> void:
	_register_input_actions()
	load_settings()


func load_settings() -> void:
	var cfg := ConfigFile.new()
	if cfg.load(PATH) == OK:
		graphics_preset = clampi(int(cfg.get_value("graficos", "preset", graphics_preset)), 0, 3)
		mouse_sensitivity = float(cfg.get_value("controles", "sensibilidade", mouse_sensitivity))
		fov = float(cfg.get_value("controles", "fov", fov))
		head_bob = bool(cfg.get_value("controles", "balanco_camera", head_bob))
		master_volume = float(cfg.get_value("audio", "volume", master_volume))
		fullscreen = bool(cfg.get_value("graficos", "tela_cheia", fullscreen))
		show_fps = bool(cfg.get_value("graficos", "mostrar_fps", show_fps))
	apply_global()


func save_settings() -> void:
	var cfg := ConfigFile.new()
	cfg.set_value("graficos", "preset", graphics_preset)
	cfg.set_value("graficos", "tela_cheia", fullscreen)
	cfg.set_value("graficos", "mostrar_fps", show_fps)
	cfg.set_value("controles", "sensibilidade", mouse_sensitivity)
	cfg.set_value("controles", "fov", fov)
	cfg.set_value("controles", "balanco_camera", head_bob)
	cfg.set_value("audio", "volume", master_volume)
	cfg.save(PATH)


func set_preset(p: int) -> void:
	graphics_preset = clampi(p, 0, 3)
	apply_global()
	save_settings()


## Aplica configurações que não dependem da cena atual.
func apply_global() -> void:
	var bus := AudioServer.get_bus_index("Master")
	AudioServer.set_bus_volume_db(bus, linear_to_db(maxf(master_volume, 0.0001)))
	if DisplayServer.get_name() != "headless":
		var mode := DisplayServer.WINDOW_MODE_FULLSCREEN if fullscreen else DisplayServer.WINDOW_MODE_WINDOWED
		if DisplayServer.window_get_mode() != mode:
			DisplayServer.window_set_mode(mode)
	var vp := get_viewport()
	if vp:
		match graphics_preset:
			0:
				vp.msaa_3d = Viewport.MSAA_DISABLED
				vp.scaling_3d_scale = 0.75
				vp.screen_space_aa = Viewport.SCREEN_SPACE_AA_FXAA
			1:
				vp.msaa_3d = Viewport.MSAA_DISABLED
				vp.scaling_3d_scale = 1.0
				vp.screen_space_aa = Viewport.SCREEN_SPACE_AA_FXAA
			2:
				vp.msaa_3d = Viewport.MSAA_2X
				vp.scaling_3d_scale = 1.0
				vp.screen_space_aa = Viewport.SCREEN_SPACE_AA_DISABLED
			3:
				vp.msaa_3d = Viewport.MSAA_4X
				vp.scaling_3d_scale = 1.0
				vp.screen_space_aa = Viewport.SCREEN_SPACE_AA_DISABLED
	apply_scene()
	changed.emit()


## Aplica qualidade aos nós da cena atual (ambiente, sol, luzes).
func apply_scene() -> void:
	var tree := get_tree()
	if tree == null:
		return
	var p := graphics_preset
	for n in tree.get_nodes_in_group("world_env"):
		var env: Environment = (n as WorldEnvironment).environment
		if env == null:
			continue
		env.ssao_enabled = p >= 1
		env.ssao_intensity = 1.6
		env.ssil_enabled = p >= 2
		env.glow_enabled = p >= 1
		env.sdfgi_enabled = p >= 3
		env.ssr_enabled = false
	for n in tree.get_nodes_in_group("sun"):
		var sun := n as DirectionalLight3D
		sun.shadow_enabled = true
		sun.directional_shadow_max_distance = [40.0, 60.0, 80.0, 120.0][p]
		sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS if p <= 1 else DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
	for n in tree.get_nodes_in_group("room_light"):
		var l := n as OmniLight3D
		# No modo Baixa apenas a luz "principal" de cada sala fica ativa.
		l.visible = p > 0 or l.has_meta("principal")
		l.shadow_enabled = p >= 3 and l.has_meta("principal")
	for n in tree.get_nodes_in_group("graphics_listener"):
		if n.has_method("on_graphics_changed"):
			n.on_graphics_changed(p)


## Mapa de controles (definido em código para permitir remapeamento futuro).
func _register_input_actions() -> void:
	var keys := {
		"mover_frente": [KEY_W, KEY_UP],
		"mover_tras": [KEY_S, KEY_DOWN],
		"mover_esquerda": [KEY_A, KEY_LEFT],
		"mover_direita": [KEY_D, KEY_RIGHT],
		"correr": [KEY_SHIFT],
		"agachar": [KEY_CTRL],
		"interagir": [KEY_E],
		"usar_equipamento": [KEY_F],
		"inventario": [KEY_TAB],
		"menu": [KEY_ESCAPE],
		"voz": [KEY_V],
		"mapa": [KEY_M],
		"celular": [KEY_P],
		"lanterna": [KEY_L],
		"captura_tela": [KEY_F12],
	}
	for action in keys:
		if not InputMap.has_action(action):
			InputMap.add_action(action)
		for k in keys[action]:
			var ev := InputEventKey.new()
			ev.physical_keycode = k
			InputMap.action_add_event(action, ev)
	if not InputMap.has_action("interagir_mouse"):
		InputMap.add_action("interagir_mouse")
		var mb := InputEventMouseButton.new()
		mb.button_index = MOUSE_BUTTON_LEFT
		InputMap.action_add_event("interagir_mouse", mb)
