class_name Humanoid
extends Node3D
## Personagem humanoide PROVISÓRIO construído em código (sem modelos externos):
## proporções derivadas da altura, biotipo, tom de pele, roupas, cabelo e
## expressões simples (sobrancelhas/boca). Animação procedural:
## caminhar, ocioso (respiração), sentar, deitar, conversar, gesticular,
## digitar e posturas clínicas (dispneia, dor abdominal, prostração).
## Substituível no futuro por um personagem riggado (GLB + AnimationTree)
## mantendo a mesma API pública (set_pose, set_walk_speed, talk, set_expression).
## Frente do personagem = +Z local.

const SKIN := [Color(0.96, 0.82, 0.70), Color(0.87, 0.68, 0.53), Color(0.76, 0.57, 0.42),
	Color(0.60, 0.42, 0.30), Color(0.45, 0.31, 0.22), Color(0.33, 0.22, 0.16)]

@export var height := 1.70
@export var build := "medio"           ## magro | medio | robusto
@export var skin := 2
@export var shirt := Color(0.3, 0.5, 0.7)
@export var pants := Color(0.2, 0.22, 0.3)
@export var hair := "curto"            ## curto | longo | preso | grisalho | careca
@export var outfit := "casual"         ## casual | scrubs | jaleco | seguranca | recepcao
@export var sex := "M"

var pose := "stand"                    ## stand | sit | lie
var posture := ""                      ## "" | dispneia | dor_abdominal | prostrado | digitando
var expression := "neutra"             ## neutra | dor | preocupada | sorriso

var j: Dictionary = {}                 ## nome da junta → Node3D
var _mats: Dictionary = {}
var _walk_speed := 0.0
var _phase := 0.0
var _t := 0.0
var _talk_left := 0.0
var _mouth: MeshInstance3D
var _brows: Array[MeshInstance3D] = []
var _target: Dictionary = {}           ## junta → Vector3 (rotação alvo)
var _pivot: Node3D
var _hip_h := 0.0
var _seat_h := 0.45
var _lie_h := 0.7


func _ready() -> void:
	_build()
	set_pose(pose)


# --------------------------------------------------------------- construção
func _mat(c: Color, rough := 0.7) -> StandardMaterial3D:
	var key := "%s|%.2f" % [c.to_html(), rough]
	if _mats.has(key):
		return _mats[key]
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.roughness = rough
	_mats[key] = m
	return m


func _joint(name: String, parent: Node3D, pos: Vector3) -> Node3D:
	var n := Node3D.new()
	n.name = name
	n.position = pos
	parent.add_child(n)
	j[name] = n
	return n


func _cap(parent: Node3D, r: float, h: float, c: Color, offset := Vector3.ZERO, scale_v := Vector3.ONE) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var cm := CapsuleMesh.new()
	cm.radius = r
	cm.height = maxf(h, r * 2.0 + 0.001)
	cm.radial_segments = 12
	cm.rings = 4
	mi.mesh = cm
	mi.position = offset
	mi.scale = scale_v
	mi.material_override = _mat(c)
	parent.add_child(mi)
	return mi


func _sph(parent: Node3D, r: float, c: Color, offset := Vector3.ZERO, scale_v := Vector3.ONE, rough := 0.6) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var sm := SphereMesh.new()
	sm.radius = r
	sm.height = r * 2.0
	sm.radial_segments = 14
	sm.rings = 8
	mi.mesh = sm
	mi.position = offset
	mi.scale = scale_v
	mi.material_override = _mat(c, rough)
	parent.add_child(mi)
	return mi


func _box(parent: Node3D, size: Vector3, c: Color, offset := Vector3.ZERO) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = size
	mi.mesh = bm
	mi.position = offset
	mi.material_override = _mat(c)
	parent.add_child(mi)
	return mi


func _build() -> void:
	var H := height
	var w := {"magro": 0.88, "medio": 1.0, "robusto": 1.18}.get(build, 1.0) as float
	var skin_c: Color = SKIN[clampi(skin, 0, SKIN.size() - 1)]
	var top := shirt
	var bottom := pants
	var sleeve_long := false
	match outfit:
		"scrubs":
			bottom = shirt
		"jaleco":
			sleeve_long = true
		"seguranca":
			top = Color(0.08, 0.08, 0.1)
			bottom = Color(0.08, 0.08, 0.1)
			sleeve_long = true
		"recepcao":
			sleeve_long = false
	var shoe := Color(0.08, 0.07, 0.07) if outfit != "scrubs" else Color(0.92, 0.92, 0.92)
	var thigh := 0.245 * H
	var shin := 0.225 * H
	var foot_h := 0.035 * H
	_hip_h = thigh + shin + foot_h
	var torso := 0.30 * H
	var upper := 0.17 * H
	var fore := 0.15 * H
	var head_r := 0.066 * H
	var shoulder_w := 0.115 * H * w
	_pivot = Node3D.new()
	_pivot.name = "Pivo"
	add_child(_pivot)
	var hips := _joint("hips", _pivot, Vector3(0, _hip_h, 0))
	_cap(hips, 0.085 * H * w * 0.7, 0.16 * H, bottom, Vector3(0, 0.02 * H, 0), Vector3(1.45, 0.6, 0.85))
	var spine := _joint("spine", hips, Vector3(0, 0.05 * H, 0))
	_cap(spine, 0.085 * H * w, torso, top, Vector3(0, torso * 0.45, 0), Vector3(1.25, 1.0, 0.72))
	if outfit == "jaleco":
		_box(spine, Vector3(0.24 * H * w, torso * 1.45, 0.14 * H * w), Color(0.95, 0.95, 0.95), Vector3(0, torso * 0.2, 0))
	if outfit == "seguranca":
		_box(spine, Vector3(0.05, 0.03, 0.01), Color(0.85, 0.7, 0.2), Vector3(-0.05, torso * 0.7, 0.085 * H * w * 0.75))
	if outfit in ["recepcao", "scrubs", "jaleco"]:
		_box(spine, Vector3(0.05, 0.07, 0.008), Color(0.95, 0.95, 0.95), Vector3(0.06, torso * 0.65, 0.085 * H * w * 0.74))  # crachá
	var neck := _joint("neck", spine, Vector3(0, torso * 0.92, 0))
	_cap(neck, 0.028 * H, 0.06 * H, skin_c, Vector3(0, 0.02 * H, 0))
	var head := _joint("head", neck, Vector3(0, 0.05 * H, 0))
	_sph(head, head_r, skin_c, Vector3(0, head_r, 0), Vector3(0.92, 1.08, 1.0))
	# Rosto
	var eye_c := Color(0.08, 0.06, 0.05)
	for s in [-1.0, 1.0]:
		_sph(head, head_r * 0.11, eye_c, Vector3(s * head_r * 0.36, head_r * 1.12, head_r * 0.88), Vector3.ONE, 0.2)
		var brow := _box(head, Vector3(head_r * 0.42, head_r * 0.07, head_r * 0.08), Color(0.15, 0.1, 0.07), Vector3(s * head_r * 0.36, head_r * 1.38, head_r * 0.86))
		brow.set_meta("side", s)
		_brows.append(brow)
	_sph(head, head_r * 0.14, skin_c.darkened(0.08), Vector3(0, head_r * 0.92, head_r * 0.98))
	_mouth = _box(head, Vector3(head_r * 0.5, head_r * 0.06, head_r * 0.05), Color(0.45, 0.18, 0.16), Vector3(0, head_r * 0.6, head_r * 0.9))
	for s in [-1.0, 1.0]:
		_sph(head, head_r * 0.2, skin_c, Vector3(s * head_r * 0.92, head_r, 0), Vector3(0.5, 1, 0.8))
	# Cabelo
	var hair_c := Color(0.12, 0.08, 0.05)
	if hair == "grisalho":
		hair_c = Color(0.72, 0.72, 0.7)
	if hair != "careca":
		_sph(head, head_r * 1.04, hair_c, Vector3(0, head_r * 1.18, -head_r * 0.12), Vector3(0.97, 0.82, 1.02), 0.8)
		if hair == "longo":
			_cap(head, head_r * 0.75, head_r * 2.6, hair_c, Vector3(0, head_r * 0.2, -head_r * 0.55), Vector3(1.25, 1, 0.6))
		elif hair == "preso":
			_sph(head, head_r * 0.42, hair_c, Vector3(0, head_r * 1.35, -head_r * 1.05))
	if outfit == "scrubs":
		_sph(head, head_r * 1.06, shirt.lightened(0.1), Vector3(0, head_r * 1.28, -head_r * 0.08), Vector3(0.98, 0.6, 1.02))  # touca
	# Braços
	for side in ["l", "r"]:
		var s := -1.0 if side == "l" else 1.0
		var sh := _joint(side + "_shoulder", spine, Vector3(s * shoulder_w, torso * 0.82, 0))
		_cap(sh, 0.036 * H * w, upper, top if true else skin_c, Vector3(0, -upper * 0.5, 0))
		var el := _joint(side + "_elbow", sh, Vector3(0, -upper, 0))
		_cap(el, 0.03 * H * w, fore, top if sleeve_long else skin_c, Vector3(0, -fore * 0.5, 0))
		var hand := _joint(side + "_hand", el, Vector3(0, -fore, 0))
		_sph(hand, 0.028 * H, skin_c, Vector3(0, -0.025 * H, 0), Vector3(0.8, 1.2, 0.6))
	# Pernas
	for side in ["l", "r"]:
		var s := -1.0 if side == "l" else 1.0
		var hp := _joint(side + "_hip", hips, Vector3(s * 0.05 * H * w, -0.02 * H, 0))
		_cap(hp, 0.048 * H * w, thigh, bottom, Vector3(0, -thigh * 0.5, 0))
		if outfit == "jaleco":
			_box(hp, Vector3(0.1 * H * w, thigh * 0.7, 0.07 * H * w), Color(0.95, 0.95, 0.95), Vector3(s * 0.01, -thigh * 0.35, 0))
		var kn := _joint(side + "_knee", hp, Vector3(0, -thigh, 0))
		_cap(kn, 0.038 * H * w, shin, bottom, Vector3(0, -shin * 0.5, 0))
		var ft := _joint(side + "_foot", kn, Vector3(0, -shin, 0))
		_box(ft, Vector3(0.055 * H, foot_h, 0.15 * H), shoe, Vector3(0, -foot_h * 0.5, 0.03 * H))
	for mi in find_children("*", "MeshInstance3D", true, false):
		(mi as MeshInstance3D).visibility_range_end = 45.0


# ------------------------------------------------------------------- API
func set_pose(p: String, seat_height := 0.45, lie_height := 0.7) -> void:
	pose = p
	_seat_h = seat_height
	_lie_h = lie_height
	if not is_inside_tree() or _pivot == null:
		return
	_pivot.rotation = Vector3.ZERO
	_pivot.position = Vector3.ZERO
	j.hips.position.y = _hip_h
	if p == "sit":
		j.hips.position = Vector3(0, _seat_h + 0.04, -0.02)
	elif p == "lie":
		_pivot.rotation.x = deg_to_rad(-90)
		_pivot.position = Vector3(0, _lie_h + 0.1, 0.0)
		j.hips.position = Vector3(0, 0, 0)


func set_posture(p: String) -> void:
	posture = p


func set_walk_speed(s: float) -> void:
	_walk_speed = s


func talk(seconds: float) -> void:
	_talk_left = seconds


func set_expression(e: String) -> void:
	expression = e


# -------------------------------------------------------------- animação
func _process(delta: float) -> void:
	if j.is_empty():
		return
	_t += delta
	_target.clear()
	var breathe := sin(_t * (3.6 if posture == "dispneia" else 1.6)) * (0.035 if posture == "dispneia" else 0.012)
	_aim("spine", Vector3(breathe, 0, 0))
	_aim("l_shoulder", Vector3(0, 0, -0.08))
	_aim("r_shoulder", Vector3(0, 0, 0.08))
	_aim("l_elbow", Vector3(-0.12, 0, 0))
	_aim("r_elbow", Vector3(-0.12, 0, 0))
	match pose:
		"stand":
			if _walk_speed > 0.05:
				_phase += delta * (_walk_speed * 4.6)
				var sw := sin(_phase)
				_aim("l_hip", Vector3(sw * 0.42, 0, 0))
				_aim("r_hip", Vector3(-sw * 0.42, 0, 0))
				_aim("l_knee", Vector3(maxf(0.0, -cos(_phase)) * 0.7, 0, 0))
				_aim("r_knee", Vector3(maxf(0.0, cos(_phase)) * 0.7, 0, 0))
				_aim("l_shoulder", Vector3(-sw * 0.35, 0, -0.08))
				_aim("r_shoulder", Vector3(sw * 0.35, 0, 0.08))
				j.hips.position.y = _hip_h + absf(cos(_phase)) * 0.018
			else:
				j.hips.position.y = _hip_h
				_aim("l_hip", Vector3(0, 0, -0.03))
				_aim("r_hip", Vector3(0, 0, 0.03))
		"sit":
			_aim("l_hip", Vector3(-1.5, 0, -0.08))
			_aim("r_hip", Vector3(-1.5, 0, 0.08))
			_aim("l_knee", Vector3(1.45, 0, 0))
			_aim("r_knee", Vector3(1.45, 0, 0))
			_aim("l_shoulder", Vector3(-0.35, 0, -0.1))
			_aim("r_shoulder", Vector3(-0.35, 0, 0.1))
			_aim("l_elbow", Vector3(-0.9, 0, 0))
			_aim("r_elbow", Vector3(-0.9, 0, 0))
		"lie":
			_aim("l_shoulder", Vector3(0, 0, -0.15))
			_aim("r_shoulder", Vector3(0, 0, 0.15))
			_aim("head", Vector3(-0.25, 0, 0))
	match posture:
		"dispneia":
			_aim("spine", Vector3(0.42 + breathe, 0, 0))
			_aim("head", Vector3(-0.3, 0, 0))
			if pose == "sit":
				_aim("l_shoulder", Vector3(-0.75, 0, -0.25))
				_aim("r_shoulder", Vector3(-0.75, 0, 0.25))
				_aim("l_elbow", Vector3(-0.35, 0, 0))
				_aim("r_elbow", Vector3(-0.35, 0, 0))
		"dor_abdominal":
			_aim("spine", Vector3(0.18 + breathe, 0, 0))
			_aim("r_shoulder", Vector3(-0.5, 0, -0.35))
			_aim("r_elbow", Vector3(-1.75, 0, 0))
		"prostrado":
			_aim("spine", Vector3(0.22 + breathe, 0, 0))
			_aim("head", Vector3(0.38, 0.08, 0))
			_aim("l_elbow", Vector3(-0.3, 0, 0))
			_aim("r_elbow", Vector3(-0.3, 0, 0))
		"digitando":
			if pose == "sit":
				var k := sin(_t * 14.0) * 0.06
				_aim("l_shoulder", Vector3(-0.75, 0, -0.1))
				_aim("r_shoulder", Vector3(-0.75, 0, 0.1))
				_aim("l_elbow", Vector3(-0.85 + k, 0, 0))
				_aim("r_elbow", Vector3(-0.85 - k, 0, 0))
	# Conversa: aceno de cabeça, boca e gesto
	var mouth_open := 0.0
	if _talk_left > 0.0:
		_talk_left -= delta
		mouth_open = absf(sin(_t * 11.0))
		var head_r: Vector3 = _target.get("head", Vector3.ZERO)
		_aim("head", head_r + Vector3(sin(_t * 4.0) * 0.06, sin(_t * 2.3) * 0.08, 0))
		if pose != "lie" and posture != "dor_abdominal":
			var g := (sin(_t * 2.6) * 0.5 + 0.5)
			_aim("r_shoulder", Vector3(-0.55 - g * 0.25, 0, 0.15))
			_aim("r_elbow", Vector3(-1.1 - g * 0.3, 0, 0))
	if _mouth:
		_mouth.scale.y = 1.0 + mouth_open * 2.2 + (0.8 if expression == "dor" else 0.0)
	for b in _brows:
		var s: float = b.get_meta("side")
		var rz := 0.0
		match expression:
			"dor": rz = s * -0.35
			"preocupada": rz = s * -0.2
			"sorriso": rz = s * 0.1
		b.rotation.z = lerpf(b.rotation.z, rz, minf(1.0, delta * 6.0))
	# Interpolação suave para os alvos
	var k2 := minf(1.0, delta * 8.0)
	for name in ["spine", "head", "neck", "l_shoulder", "r_shoulder", "l_elbow", "r_elbow", "l_hip", "r_hip", "l_knee", "r_knee"]:
		var tgt: Vector3 = _target.get(name, Vector3.ZERO)
		var n: Node3D = j[name]
		n.rotation = n.rotation.lerp(tgt, k2)


func _aim(name: String, rot: Vector3) -> void:
	_target[name] = rot
