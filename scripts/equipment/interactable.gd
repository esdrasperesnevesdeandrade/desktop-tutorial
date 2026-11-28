class_name Interactable
extends StaticBody3D
## Base de todos os objetos com os quais o jogador interage.
##   E  → interact()  (examinar / ação principal)
##   F  → use()       (utilizar o equipamento)
## Subclasses sobrescrevem `_primary_label()`, `_use_label()` e `use()`.

var item_id := ""          ## id do modelo na biblioteca
var instance_id := ""      ## id único na planta (opcional)
var display_name := ""
var description := ""
var model: Node3D           ## raiz do GLB instanciado
var data: Dictionary = {}


func configure(id: String, lib: Dictionary, entry: Dictionary, model_root: Node3D) -> void:
	item_id = id
	instance_id = str(entry.get("id", ""))
	display_name = str(lib.get("nome", id))
	description = str(lib.get("descricao", ""))
	data = entry
	model = model_root


func _ready() -> void:
	add_to_group("interactable")
	add_to_group("equipment")
	_setup()


func _setup() -> void:
	pass


func _primary_label() -> String:
	return "Examinar"


func _use_label() -> String:
	return ""


func get_prompt(_player: Node) -> String:
	var s := "[E] %s — %s" % [_primary_label(), display_name]
	var u := _use_label()
	if u != "":
		s += "     [F] %s" % u
	return s


func interact(_player: Node) -> void:
	show_info()


func use(_player: Node) -> void:
	if _use_label() == "":
		show_info()


func show_info(extra: String = "") -> void:
	var text := description
	if extra != "":
		text += ("\n\n" if text != "" else "") + extra
	var hud := get_tree().get_first_node_in_group("hud")
	if hud:
		hud.show_info(display_name, text)


func toast(text: String, kind := "info") -> void:
	GameState.notify.emit(text, kind)


## Procura um nó nomeado dentro do modelo importado (ex.: "screen").
func find_part(part: String) -> MeshInstance3D:
	if model == null:
		return null
	var n := model.find_child(part, true, false)
	if n is MeshInstance3D:
		return n
	for c in model.find_children(part + "*", "MeshInstance3D", true, false):
		return c
	return null


## Cria um QuadMesh exatamente à frente de uma peça (tela), voltado para +Z
## local do objeto, para receber shaders ou texturas dinâmicas.
func make_screen_quad(part_name: String, mat: Material) -> MeshInstance3D:
	var part := find_part(part_name)
	if part == null:
		return null
	var aabb := part.get_aabb()
	var xf := global_transform.affine_inverse() * part.global_transform
	aabb = xf * aabb
	var q := MeshInstance3D.new()
	var qm := QuadMesh.new()
	qm.size = Vector2(aabb.size.x, aabb.size.y)
	q.mesh = qm
	q.material_override = mat
	q.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	q.position = aabb.get_center() + Vector3(0, 0, aabb.size.z * 0.5 + 0.0015)
	add_child(q)
	return q
