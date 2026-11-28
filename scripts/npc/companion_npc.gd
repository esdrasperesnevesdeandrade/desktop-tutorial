class_name CompanionNPC
extends NPCAgent
## Acompanhante: segue o paciente e fica ao lado dele. Interagir com o
## acompanhante abre o mesmo atendimento (é quem responde à anamnese quando
## o caso define o informante como acompanhante).

var leader: PatientNPC
var _repath := 0.0


func _ready() -> void:
	super._ready()
	add_to_group("companion")


func _process(delta: float) -> void:
	if leader == null or not is_instance_valid(leader):
		return
	_repath -= delta
	if _repath > 0.0:
		return
	_repath = 0.6
	var side := Basis(Vector3.UP, leader.rotation.y) * Vector3(0.75, 0, -0.1)
	var target := leader.global_position + side
	if leader.moving or global_position.distance_to(target) > 1.2:
		if global_position.distance_to(target) > 0.6:
			go_to(target, Callable(), leader.rotation.y)
	else:
		face(leader.rotation.y + PI * 0.15)


func get_prompt(player: Node) -> String:
	if leader and is_instance_valid(leader):
		var p := leader.get_prompt(player)
		return p.replace(leader.display_name, "%s (acompanhante de %s)" % [display_name, leader.display_name])
	return display_name


func interact(player: Node) -> void:
	if leader and is_instance_valid(leader):
		leader.interact(player)


func use(player: Node) -> void:
	interact(player)
