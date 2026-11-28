class_name Door
extends Node3D
## Porta interativa. Tipos: "simples", "dupla" (folhas de giro) e
## "automatica" (vidro de correr com sensor de presença).
## A porta é construída em código a partir dos dados da planta para que cada
## UPA possa ter dimensões próprias sem duplicar cenas.

signal toggled(is_open: bool)

const LEAF_HEIGHT := 2.1
const LEAF_THICK := 0.045
const OPEN_ANGLE := 100.0

var door_id := ""
var kind := "simples"
var width := 1.0
var label := ""           ## nome exibido no prompt ("Consultório 1")
var swing_sign := 1.0     ## lado para onde a porta abre (+1 = +Z local)
var is_open := false
var locked := false

var _leaves: Array[Node3D] = []
var _tween: Tween
var _sensor: Area3D
var _inside := 0
var _npc_sensor: Area3D
var _npcs_inside := 0
var _npc_opened := false


func setup(id: String, k: String, w: float, lbl: String, swing: float) -> void:
	door_id = id
	kind = k
	width = w
	label = lbl
	swing_sign = swing
	name = "Porta_" + id


func _ready() -> void:
	add_to_group("doors")
	add_to_group("interactable")
	if kind == "automatica":
		_build_sliding()
	elif kind == "dupla":
		_build_leaf(-width * 0.5, width * 0.5, 1.0)
		_build_leaf(width * 0.5, width * 0.5, -1.0)
	else:
		_build_leaf(-width * 0.5, width, 1.0)
	_build_frame()
	if kind != "automatica":
		_build_npc_sensor()


## Sensor para NPCs: a porta abre sozinha quando um personagem se aproxima
## e volta a fechar depois que ele passa (se tiver sido aberta por ele).
func _build_npc_sensor() -> void:
	_npc_sensor = Area3D.new()
	_npc_sensor.collision_layer = 0
	_npc_sensor.collision_mask = 32
	var cs := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = Vector3(width + 0.6, 2.0, 3.4)
	cs.shape = bs
	cs.position = Vector3(0, 1.0, 0)
	_npc_sensor.add_child(cs)
	add_child(_npc_sensor)
	_npc_sensor.body_entered.connect(func(b):
		if not b.is_in_group("npc"):
			return
		_npcs_inside += 1
		if not is_open:
			_npc_opened = true
			set_open(true))
	_npc_sensor.body_exited.connect(func(b):
		if not b.is_in_group("npc"):
			return
		_npcs_inside = maxi(0, _npcs_inside - 1)
		if _npcs_inside == 0 and _npc_opened:
			get_tree().create_timer(1.2).timeout.connect(func():
				if _npcs_inside == 0 and _npc_opened and is_inside_tree():
					_npc_opened = false
					set_open(false)))


# ------------------------------------------------------------------ construção
func _build_leaf(hinge_x: float, leaf_w: float, dir: float) -> void:
	## Pivô na dobradiça; a folha se estende na direção `dir` ao longo de X.
	var pivot := Node3D.new()
	pivot.position = Vector3(hinge_x, 0, 0)
	pivot.set_meta("dir", dir)
	add_child(pivot)
	var body := AnimatableBody3D.new()
	body.sync_to_physics = false
	body.collision_layer = 4      # camada "portas"
	body.collision_mask = 0
	pivot.add_child(body)
	var w := leaf_w - 0.02
	var cx := dir * (leaf_w * 0.5)
	var shape := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = Vector3(w, LEAF_HEIGHT - 0.02, LEAF_THICK)
	shape.shape = bs
	shape.position = Vector3(cx, LEAF_HEIGHT * 0.5, 0)
	body.add_child(shape)
	# Folha (MDF) + chapa de proteção inferior + visor de vidro + maçaneta
	_mesh(body, Vector3(w, LEAF_HEIGHT - 0.02, LEAF_THICK), Vector3(cx, LEAF_HEIGHT * 0.5, 0), "porta_mdf")
	_mesh(body, Vector3(w - 0.04, 0.3, LEAF_THICK + 0.006), Vector3(cx, 0.17, 0), "chapa_inox")
	if leaf_w >= 0.7:
		_mesh(body, Vector3(0.25, 0.5, LEAF_THICK + 0.004), Vector3(cx, 1.45, 0), "vidro")
	var hx := dir * (leaf_w - 0.09)
	for s in [-1.0, 1.0]:
		_mesh(body, Vector3(0.14, 0.025, 0.025), Vector3(hx - dir * 0.05, 1.0, s * 0.045), "chapa_inox")
	_leaves.append(pivot)


func _build_sliding() -> void:
	## Duas folhas de vidro que correm lateralmente; abrem pela presença.
	for dir in [-1.0, 1.0]:
		var pivot := Node3D.new()
		pivot.set_meta("dir", dir)
		pivot.set_meta("closed_x", dir * width * 0.25)
		pivot.position = Vector3(dir * width * 0.25, 0, 0)
		add_child(pivot)
		var body := AnimatableBody3D.new()
		body.sync_to_physics = false
		body.collision_layer = 4
		body.collision_mask = 0
		pivot.add_child(body)
		var shape := CollisionShape3D.new()
		var bs := BoxShape3D.new()
		bs.size = Vector3(width * 0.5, LEAF_HEIGHT, 0.03)
		shape.shape = bs
		shape.position = Vector3(0, LEAF_HEIGHT * 0.5, 0)
		body.add_child(shape)
		_mesh(body, Vector3(width * 0.5 - 0.02, LEAF_HEIGHT - 0.06, 0.012), Vector3(0, LEAF_HEIGHT * 0.5, 0), "vidro")
		for y in [0.03, LEAF_HEIGHT - 0.03]:
			_mesh(body, Vector3(width * 0.5, 0.06, 0.04), Vector3(0, y, 0), "aluminio")
		for x in [-width * 0.25 + 0.02, width * 0.25 - 0.02]:
			_mesh(body, Vector3(0.04, LEAF_HEIGHT, 0.04), Vector3(x, LEAF_HEIGHT * 0.5, 0), "aluminio")
		_leaves.append(pivot)
	_sensor = Area3D.new()
	_sensor.collision_layer = 0
	_sensor.collision_mask = 2 | 32   # jogador e NPCs
	var cs := CollisionShape3D.new()
	var bs2 := BoxShape3D.new()
	bs2.size = Vector3(width + 1.0, 2.0, 4.0)
	cs.shape = bs2
	cs.position = Vector3(0, 1.0, 0)
	_sensor.add_child(cs)
	add_child(_sensor)
	_sensor.body_entered.connect(func(_b): _inside += 1; set_open(true))
	_sensor.body_exited.connect(func(_b):
		_inside = maxi(0, _inside - 1)
		if _inside == 0:
			set_open(false))


func _build_frame() -> void:
	## Batentes de alumínio/madeira e soleira.
	var h := LEAF_HEIGHT
	var m := "aluminio" if kind == "automatica" else "porta_mdf"
	for s in [-1.0, 1.0]:
		_mesh(self, Vector3(0.05, h + 0.05, 0.17), Vector3(s * (width * 0.5 + 0.025), (h + 0.05) * 0.5, 0), m)
	_mesh(self, Vector3(width + 0.1, 0.05, 0.17), Vector3(0, h + 0.025, 0), m)


func _mesh(parent: Node3D, size: Vector3, pos: Vector3, mat_id: String) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = size
	mi.mesh = bm
	mi.position = pos
	mi.material_override = UPAMaterials.get_mat(mat_id)
	parent.add_child(mi)
	return mi


# ------------------------------------------------------------------ interação
func get_prompt(_player: Node) -> String:
	if kind == "automatica":
		return "Porta automática — %s" % label
	if locked:
		return "%s (trancada)" % label
	return "[E] %s porta — %s" % ["Fechar" if is_open else "Abrir", label]


func interact(_player: Node) -> void:
	if kind == "automatica":
		return
	if locked:
		GameState.notify.emit("A porta está trancada.", "aviso")
		return
	_npc_opened = false
	set_open(not is_open)


func use(player: Node) -> void:
	interact(player)


func set_open(v: bool, instant := false) -> void:
	if v == is_open and not instant:
		return
	is_open = v
	if _tween and _tween.is_valid():
		_tween.kill()
	if not instant:
		_tween = create_tween().set_parallel(true).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	for leaf in _leaves:
		var dir: float = leaf.get_meta("dir")
		if kind == "automatica":
			var cx: float = leaf.get_meta("closed_x")
			var target := Vector3(cx + dir * width * 0.48 if v else cx, 0, 0)
			if instant:
				leaf.position = target
			else:
				_tween.tween_property(leaf, "position", target, 0.6)
		else:
			var ang := deg_to_rad(OPEN_ANGLE) * dir * -swing_sign if v else 0.0
			if instant:
				leaf.rotation.y = ang
			else:
				_tween.tween_property(leaf, "rotation:y", ang, 0.75)
	if not instant and is_inside_tree():
		Audio.play_3d("porta_abrir" if v else "porta_fechar", self, -4.0)
	toggled.emit(v)
