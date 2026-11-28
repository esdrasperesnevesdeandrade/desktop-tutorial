class_name Player
extends CharacterBody3D
## Médico controlado em primeira pessoa.
## WASD move, mouse olha, Shift corre, Ctrl agacha, E interage, F usa
## equipamento, L lanterna. Movimento suave e sem balanço de câmera por
## padrão (opção de conforto em Configurações).

signal focus_changed(prompt: String)

@export var walk_speed := 2.7        ## m/s (caminhada rápida de plantão)
@export var run_speed := 4.6
@export var crouch_speed := 1.4
@export var acceleration := 12.0
@export var air_control := 0.3
@export var eye_height := 1.65
@export var interact_distance := 2.4

var camera: Camera3D
var head: Node3D
var ray: RayCast3D
var flashlight: SpotLight3D
var focused: Node = null
var sitting_at: Node3D = null
var input_enabled := true

var _yaw := 0.0
var _pitch := 0.0
var _gravity: float = ProjectSettings.get_setting("physics/3d/default_gravity", 9.8)
var _step_accum := 0.0
var _bob_t := 0.0
var _crouch := 0.0
var _stand_xform: Transform3D
var _steps: Array[AudioStream] = []
var _room_timer := 0.0
var _builder: UPABuilder


func _ready() -> void:
	add_to_group("player")
	collision_layer = 2
	collision_mask = 1 | 4 | 32
	floor_snap_length = 0.3
	floor_max_angle = deg_to_rad(46)
	var cs := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.3
	cap.height = 1.8
	cs.shape = cap
	cs.position = Vector3(0, 0.9, 0)
	cs.name = "Colisao"
	add_child(cs)
	head = Node3D.new()
	head.name = "Cabeca"
	head.position = Vector3(0, eye_height, 0)
	add_child(head)
	camera = Camera3D.new()
	camera.name = "Camera"
	camera.near = 0.05
	camera.far = 400.0
	camera.current = true
	head.add_child(camera)
	ray = RayCast3D.new()
	ray.target_position = Vector3(0, 0, -interact_distance)
	ray.collision_mask = 1 | 4 | 32
	ray.add_exception(self)
	camera.add_child(ray)
	flashlight = SpotLight3D.new()
	flashlight.spot_range = 18.0
	flashlight.spot_angle = 28.0
	flashlight.light_energy = 2.5
	flashlight.visible = false
	flashlight.position = Vector3(0.15, -0.1, 0)
	camera.add_child(flashlight)
	for i in 4:
		var p := "res://assets/audio/sfx/passo_%d.wav" % i
		if ResourceLoader.exists(p):
			_steps.append(load(p))
	_yaw = rotation.y
	rotation = Vector3.ZERO
	_apply_look()
	Settings.changed.connect(_on_settings)
	_on_settings()
	_builder = get_tree().get_first_node_in_group("upa_builder") as UPABuilder
	if DisplayServer.get_name() != "headless":
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED


func _on_settings() -> void:
	if camera:
		camera.fov = Settings.fov


func _unhandled_input(event: InputEvent) -> void:
	if not input_enabled or get_tree().paused:
		return
	if GameState.player_busy and sitting_at == null:
		return   # tela de atendimento, inventário, mapa ou celular aberto
	if event is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		_yaw -= event.relative.x * Settings.mouse_sensitivity
		_pitch = clampf(_pitch - event.relative.y * Settings.mouse_sensitivity, deg_to_rad(-85), deg_to_rad(85))
		_apply_look()
	elif event.is_action_pressed("interagir") or event.is_action_pressed("interagir_mouse"):
		if sitting_at:
			stand_up()
		elif focused and focused.has_method("interact"):
			focused.interact(self)
			_refresh_focus(true)
		get_viewport().set_input_as_handled()
	elif event.is_action_pressed("usar_equipamento"):
		if focused and focused.has_method("use"):
			focused.use(self)
			_refresh_focus(true)
		get_viewport().set_input_as_handled()
	elif event.is_action_pressed("lanterna"):
		flashlight.visible = not flashlight.visible


func _apply_look() -> void:
	if head == null:
		return
	head.rotation = Vector3(0, _yaw, 0)
	camera.rotation = Vector3(_pitch, 0, 0)


## Direção para onde o jogador olha no plano horizontal.
func look_dir() -> Vector3:
	return -head.global_transform.basis.z


func set_look(yaw_rad: float, pitch_rad: float = 0.0) -> void:
	_yaw = yaw_rad
	_pitch = pitch_rad
	_apply_look()


func _physics_process(delta: float) -> void:
	if sitting_at:
		return
	var input := Vector2.ZERO
	if input_enabled and not GameState.player_busy:
		input = Input.get_vector("mover_esquerda", "mover_direita", "mover_frente", "mover_tras")
	var crouching := input_enabled and Input.is_action_pressed("agachar")
	_crouch = move_toward(_crouch, 1.0 if crouching else 0.0, delta * 4.0)
	head.position.y = lerpf(eye_height, 1.1, _crouch)
	var speed := walk_speed
	if crouching:
		speed = crouch_speed
	elif input_enabled and Input.is_action_pressed("correr"):
		speed = run_speed
	var basis := Basis(Vector3.UP, _yaw)
	var wish := (basis * Vector3(input.x, 0, input.y))
	if wish.length() > 1.0:
		wish = wish.normalized()
	var target := wish * speed
	var accel := acceleration if is_on_floor() else acceleration * air_control
	velocity.x = move_toward(velocity.x, target.x, accel * speed * delta)
	velocity.z = move_toward(velocity.z, target.z, accel * speed * delta)
	if not is_on_floor():
		velocity.y -= _gravity * delta
	else:
		velocity.y = maxf(velocity.y, -0.1)
	move_and_slide()
	_footsteps(delta)
	_head_bob(delta)
	_room_timer -= delta
	if _room_timer <= 0.0:
		_room_timer = 0.2
		_update_room()


func _process(_delta: float) -> void:
	_refresh_focus()


func _refresh_focus(force := false) -> void:
	var hit: Node = null
	if not sitting_at and ray and ray.is_colliding():
		var c := ray.get_collider() as Node
		while c != null:
			if c.has_method("get_prompt"):
				hit = c
				break
			c = c.get_parent()
	if hit != focused or force:
		focused = hit
		focus_changed.emit(hit.get_prompt(self) if hit else "")


func _footsteps(delta: float) -> void:
	var hv := Vector2(velocity.x, velocity.z).length()
	if not is_on_floor() or hv < 0.5 or _steps.is_empty():
		return
	_step_accum += hv * delta
	var stride := 0.75 if hv < 3.5 else 1.0
	if _step_accum >= stride:
		_step_accum = 0.0
		var p := AudioStreamPlayer3D.new()
		p.stream = _steps.pick_random()
		p.volume_db = -14.0
		p.pitch_scale = randf_range(0.9, 1.1)
		p.position = Vector3(0, 0.05, 0)
		add_child(p)
		p.play()
		p.finished.connect(p.queue_free)


func _head_bob(delta: float) -> void:
	if not Settings.head_bob:
		camera.position = Vector3.ZERO
		return
	var hv := Vector2(velocity.x, velocity.z).length()
	if hv > 0.3 and is_on_floor():
		_bob_t += delta * hv * 2.2
		camera.position = Vector3(cos(_bob_t * 0.5) * 0.012, sin(_bob_t) * 0.018, 0)
	else:
		camera.position = camera.position.lerp(Vector3.ZERO, delta * 6.0)


func _update_room() -> void:
	if _builder == null:
		_builder = get_tree().get_first_node_in_group("upa_builder") as UPABuilder
		if _builder == null:
			return
	var r := _builder.room_at(global_position)
	if r.is_empty():
		GameState.set_room("", "Área externa — %s" % _builder.layout.get("nome_jogo", "UPA"))
	else:
		GameState.set_room(r["id"], r["nome"])


# ---------------------------------------------------------------- computador
func sit_at(station: Node3D) -> void:
	if sitting_at or not station.has_method("seat_transform"):
		return
	sitting_at = station
	GameState.player_busy = true
	_stand_xform = global_transform
	var seat: Transform3D = station.seat_transform()
	velocity = Vector3.ZERO
	var tw := create_tween().set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	tw.tween_property(self, "global_position", seat.origin, 0.45)
	tw.parallel().tween_property(head, "position:y", 1.2, 0.45)
	var target_yaw := seat.basis.get_euler().y
	tw.parallel().tween_method(func(v: float): set_look(v, lerpf(_pitch, deg_to_rad(-12), 0.5)), _yaw,
			_closest_angle(_yaw, target_yaw), 0.45)
	collision_layer = 0
	tw.tween_callback(func():
		_update_room()
		var hud := get_tree().get_first_node_in_group("hud")
		if hud:
			hud.open_pep(station))


func stand_up() -> void:
	if sitting_at == null:
		return
	var hud := get_tree().get_first_node_in_group("hud")
	if hud:
		hud.close_pep()
	var tw := create_tween().set_trans(Tween.TRANS_SINE)
	tw.tween_property(self, "global_position", _stand_xform.origin, 0.35)
	tw.parallel().tween_property(head, "position:y", eye_height, 0.35)
	tw.tween_callback(func():
		sitting_at = null
		collision_layer = 2
		GameState.player_busy = false
		if DisplayServer.get_name() != "headless":
			Input.mouse_mode = Input.MOUSE_MODE_CAPTURED)


func _closest_angle(from: float, to: float) -> float:
	return from + wrapf(to - from, -PI, PI)
