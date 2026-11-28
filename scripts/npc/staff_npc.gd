class_name StaffNPC
extends NPCAgent
## Profissional da UPA (personagem fictício): recepção, enfermagem,
## segurança, limpeza. Pode ficar sentado, em pé ou fazer ronda.

var role := "enfermagem"
var lines: Array[String] = []
var patrol: Array[Vector3] = []
var _patrol_i := 0
var _line_i := 0


func _ready() -> void:
	super._ready()
	add_to_group("staff")


func start_patrol(points: Array[Vector3]) -> void:
	patrol = points
	_next_patrol()


func _next_patrol() -> void:
	if patrol.is_empty() or not is_inside_tree():
		return
	var p := patrol[_patrol_i % patrol.size()]
	_patrol_i += 1
	go_to(p, func():
		get_tree().create_timer(randf_range(3.0, 6.0)).timeout.connect(_next_patrol))


func get_prompt(_player: Node) -> String:
	return "[E] Conversar — %s" % display_name


func interact(_player: Node) -> void:
	var dir := get_tree().get_first_node_in_group("patient_director")
	var line := ""
	if dir and dir.has_method("staff_line"):
		line = dir.staff_line(self)
	if line == "" and not lines.is_empty():
		line = lines[_line_i % lines.size()]
		_line_i += 1
	if line != "":
		body.talk(clampf(line.length() * 0.045, 1.0, 5.0))
		GameState.notify.emit("%s: \"%s\"" % [display_name, line], "info")


func use(player: Node) -> void:
	interact(player)
