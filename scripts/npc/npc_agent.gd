class_name NPCAgent
extends CharacterBody3D
## Personagem não jogável com navegação (NavigationMesh + NavigationAgent3D),
## desvio de outros agentes, abertura de portas (sensor nas portas) e ações
## de sentar/deitar em assentos registrados pelo UPABuilder.

signal arrived

@export var walk_speed := 1.15

var body: Humanoid
var nav: NavigationAgent3D
var display_name := "Funcionário(a)"
var seat: Dictionary = {}           ## assento ocupado
var moving := false
var _on_arrive: Callable
var _stuck_t := 0.0
var _last_pos := Vector3.ZERO
var _retries := 0
var _face_yaw := NAN
var _safe_velocity := Vector3.ZERO
var _builder: UPABuilder


func setup_body(cfg: Dictionary) -> void:
	body = Humanoid.new()
	body.name = "Corpo"
	body.height = float(cfg.get("altura", 1.7))
	body.build = cfg.get("biotipo", "medio")
	body.skin = int(cfg.get("pele", 2))
	var sc = cfg.get("camisa", [0.3, 0.5, 0.7])
	body.shirt = sc if sc is Color else Color(sc[0], sc[1], sc[2])
	var pc = cfg.get("calca", [0.2, 0.2, 0.3])
	body.pants = pc if pc is Color else Color(pc[0], pc[1], pc[2])
	body.hair = cfg.get("cabelo", "curto")
	body.outfit = cfg.get("roupa", "casual")
	body.sex = cfg.get("sexo", "M")


func _ready() -> void:
	add_to_group("npc")
	collision_layer = 32
	collision_mask = 1 | 2
	if body == null:
		setup_body({})
	add_child(body)
	var cs := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.25
	cap.height = body.height
	cs.shape = cap
	cs.position = Vector3(0, body.height * 0.5, 0)
	add_child(cs)
	nav = NavigationAgent3D.new()
	nav.path_desired_distance = 0.45
	nav.target_desired_distance = 0.3
	nav.radius = 0.3
	nav.height = body.height
	nav.max_speed = walk_speed * 1.5
	nav.avoidance_enabled = true
	nav.neighbor_distance = 3.0
	nav.time_horizon_agents = 1.2
	nav.avoidance_layers = 1
	nav.avoidance_mask = 1
	nav.velocity_computed.connect(func(v): _safe_velocity = v)
	add_child(nav)
	_builder = get_tree().get_first_node_in_group("upa_builder") as UPABuilder


## Caminha até `pos`; chama `on_arrive` ao chegar.
func go_to(pos: Vector3, on_arrive: Callable = Callable(), face_yaw := NAN) -> void:
	release_seat()
	body.set_pose("stand")
	moving = true
	_on_arrive = on_arrive
	_face_yaw = face_yaw
	_retries = 0
	_stuck_t = 0.0
	_last_pos = global_position
	nav.target_position = pos


func stop() -> void:
	moving = false
	velocity = Vector3.ZERO
	body.set_walk_speed(0.0)


func _physics_process(delta: float) -> void:
	if not moving:
		if not is_nan(_face_yaw):
			rotation.y = lerp_angle(rotation.y, _face_yaw, minf(1.0, delta * 6.0))
		return
	if nav.is_navigation_finished():
		_finish()
		return
	var next := nav.get_next_path_position()
	var dir := next - global_position
	dir.y = 0
	var desired := dir.normalized() * walk_speed if dir.length() > 0.01 else Vector3.ZERO
	nav.velocity = desired
	var v := _safe_velocity if nav.avoidance_enabled else desired
	if v.length() < 0.05:
		v = desired
	velocity = Vector3(v.x, 0, v.z)
	move_and_slide()
	global_position.y = 0.0
	var flat := Vector2(velocity.x, velocity.z)
	if flat.length() > 0.1:
		rotation.y = lerp_angle(rotation.y, atan2(velocity.x, velocity.z), minf(1.0, delta * 8.0))
	body.set_walk_speed(flat.length())
	_check_stuck(delta)


func _check_stuck(delta: float) -> void:
	_stuck_t += delta
	if _stuck_t < 2.5:
		return
	var moved := global_position.distance_to(_last_pos)
	_stuck_t = 0.0
	_last_pos = global_position
	if moved > 0.25:
		_retries = 0
		return
	_retries += 1
	if _retries <= 2:
		# Desvio lateral simples e novo cálculo de rota
		global_position += Vector3(randf_range(-0.3, 0.3), 0, randf_range(-0.3, 0.3))
		nav.target_position = nav.target_position
	else:
		# Plano B (raro): avança direto ao próximo ponto do caminho
		var next := nav.get_next_path_position()
		global_position = Vector3(next.x, 0, next.z)
		_retries = 0
		push_warning("NPC %s destravado por salto ao próximo ponto do caminho." % name)


func _finish() -> void:
	moving = false
	velocity = Vector3.ZERO
	body.set_walk_speed(0.0)
	var cb := _on_arrive
	_on_arrive = Callable()
	arrived.emit()
	if cb.is_valid():
		cb.call()


## Ocupa um assento (dicionário do UPABuilder.seats).
func sit_on(s: Dictionary) -> void:
	release_seat()
	seat = s
	s["ocupante"] = self
	moving = false
	_face_yaw = NAN
	global_position = s["pos"] + Basis(Vector3.UP, s["yaw"]) * Vector3(0, 0, 0.04)
	global_position.y = 0.0
	rotation.y = s["yaw"]
	collision_layer = 0
	if s.get("tipo") == "leito":
		body.set_pose("lie", 0.45, float(s.get("altura", 0.62)))
	else:
		body.set_pose("sit", float(s.get("altura", 0.45)))


func release_seat() -> void:
	if not seat.is_empty():
		if seat.get("ocupante") == self:
			seat["ocupante"] = null
		seat = {}
	collision_layer = 32
	if body:
		body.set_pose("stand")


func face(yaw: float) -> void:
	_face_yaw = yaw


## Caminha até um assento livre e senta.
func go_sit(s: Dictionary, on_seated: Callable = Callable()) -> void:
	s["reservado"] = self
	var approach: Vector3 = s["pos"] + Basis(Vector3.UP, s["yaw"]) * Vector3(0, 0, 0.55)
	if s.get("tipo") == "leito":
		approach = s["pos"] + Basis(Vector3.UP, s["yaw"]) * Vector3(0.75, 0, 0)
	go_to(approach, func():
		s.erase("reservado")
		sit_on(s)
		if on_seated.is_valid():
			on_seated.call())


func _exit_tree() -> void:
	if not seat.is_empty() and seat.get("ocupante") == self:
		seat["ocupante"] = null
