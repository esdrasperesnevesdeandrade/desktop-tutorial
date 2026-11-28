extends Node3D
## Cena jogável de uma UPA: monta ambiente, planta, jogador e HUD.
## A mesma cena-base serve para qualquer unidade (muda apenas `layout_path`).

@export_file("*.json") var layout_path := "res://data/upas/layouts/caruaru_estadual.json"
@export var force_night := false

var builder: UPABuilder
var player: Player
var hud: HUD
var director: PatientDirector
var env: WorldEnvironment
var sun: DirectionalLight3D
var _amb_in: AudioStreamPlayer
var _amb_out: AudioStreamPlayer


func _ready() -> void:
	var night := force_night or GameState.shift_kind == "noturno"
	_build_environment(night)
	builder = UPABuilder.new()
	builder.name = "UPA"
	builder.layout_path = layout_path
	builder.add_to_group("upa_builder")
	add_child(builder)       # constrói no _ready
	builder.set_night(night)

	player = Player.new()
	player.name = "Jogador"
	var sp: Dictionary = builder.layout.get("spawn", {"p": [0, 0], "r": 0})
	player.position = Vector3(sp["p"][0], 0.05, sp["p"][1])
	player.rotation.y = deg_to_rad(float(sp.get("r", 0)))
	add_child(player)

	director = PatientDirector.new()
	director.name = "Pacientes"
	add_child(director)

	hud = HUD.new()
	hud.name = "HUD"
	hud.builder = builder
	add_child(hud)
	hud.bind_player(player)
	_build_ambience()
	Settings.apply_scene()
	if not GameState.shift_running:
		GameState.shift_running = true
	var msg := "Bem-vindo(a) à %s. Seu plantão %s começou às %s." % [builder.layout.get("nome_jogo", "UPA"),
		GameState.shift_kind, GameState.clock_text()]
	hud.toast(msg, "ok")
	hud.toast("Os pacientes chegam à recepção e passam pela classificação de risco. Chame-os pelo e-PEP de um consultório.", "info")


func _build_environment(night: bool) -> void:
	env = WorldEnvironment.new()
	env.add_to_group("world_env")
	var e := Environment.new()
	var sky := Sky.new()
	var sm := ProceduralSkyMaterial.new()
	if night:
		sm.sky_top_color = Color(0.02, 0.03, 0.08)
		sm.sky_horizon_color = Color(0.08, 0.09, 0.14)
		sm.ground_horizon_color = Color(0.05, 0.05, 0.07)
		sm.ground_bottom_color = Color(0.01, 0.01, 0.02)
		sm.sun_angle_max = 1.0
	else:
		sm.sky_top_color = Color(0.22, 0.45, 0.78)
		sm.sky_horizon_color = Color(0.68, 0.78, 0.88)
		sm.ground_horizon_color = Color(0.6, 0.62, 0.6)
		sm.ground_bottom_color = Color(0.25, 0.24, 0.22)
	sky.sky_material = sm
	e.background_mode = Environment.BG_SKY
	e.sky = sky
	e.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	e.ambient_light_energy = 0.25 if night else 0.55
	e.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	e.tonemap_mode = Environment.TONE_MAPPER_AGX
	e.tonemap_exposure = 1.0
	e.tonemap_white = 6.0
	e.ssao_enabled = true
	e.ssao_radius = 0.8
	e.ssao_intensity = 1.6
	e.ssil_enabled = true
	e.glow_enabled = true
	e.glow_intensity = 0.35
	e.glow_bloom = 0.04
	e.glow_hdr_threshold = 1.2
	e.adjustment_enabled = true
	e.adjustment_saturation = 1.05
	e.adjustment_contrast = 1.04
	e.sdfgi_use_occlusion = true
	e.sdfgi_cascades = 4
	e.fog_enabled = false
	env.environment = e
	add_child(env)

	sun = DirectionalLight3D.new()
	sun.add_to_group("sun")
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
	sun.shadow_blur = 1.5
	if night:
		sun.light_color = Color(0.55, 0.65, 0.9)
		sun.light_energy = 0.08
		sun.rotation_degrees = Vector3(-50, 40, 0)
	else:
		# Sol tropical de manhã alta (Agreste pernambucano)
		sun.light_color = Color(1.0, 0.96, 0.88)
		sun.light_energy = 1.6
		sun.rotation_degrees = Vector3(-58, -35, 0)
	add_child(sun)


func _build_ambience() -> void:
	_amb_in = _loop("res://assets/audio/ambient/hvac_loop.wav", -16.0)
	_amb_out = _loop("res://assets/audio/ambient/externo_loop.wav", -18.0)


func _loop(path: String, db: float) -> AudioStreamPlayer:
	if not ResourceLoader.exists(path):
		return null
	var s: AudioStreamWAV = load(path)
	s.loop_mode = AudioStreamWAV.LOOP_FORWARD
	s.loop_end = s.data.size() / 2
	var p := AudioStreamPlayer.new()
	p.stream = s
	p.volume_db = db
	p.autoplay = true
	add_child(p)
	return p


func _process(delta: float) -> void:
	if _amb_in == null or _amb_out == null:
		return
	var inside := GameState.current_room_id != ""
	_amb_in.volume_db = move_toward(_amb_in.volume_db, -14.0 if inside else -40.0, delta * 30.0)
	_amb_out.volume_db = move_toward(_amb_out.volume_db, -40.0 if inside else -16.0, delta * 30.0)
