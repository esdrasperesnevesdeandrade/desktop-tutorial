extends Interactable
## Monitor multiparamétrico. Nesta fase exibe um "paciente demonstrativo"
## (parâmetros fixos). Na Fase 3 será ligado ao PhysiologyEngine do leito.

const SHADER := preload("res://assets/shaders/monitor_ecg.gdshader")

var powered := true
var heart_rate := 78.0
var spo2 := 98
var resp_rate := 16
var bp := "122/78"
var rhythm := 0
var _mat: ShaderMaterial
var _t := 0.0
var _last_beat := -1
var _labels := {}
var _beep_enabled := true


func _setup() -> void:
	_mat = ShaderMaterial.new()
	_mat.shader = SHADER
	var q := make_screen_quad("screen", _mat)
	if q:
		var size: Vector2 = (q.mesh as QuadMesh).size
		var base := q.position
		var rows := [["fc", "FC", "%d" % heart_rate, Color(0.2, 1, 0.4), 0.30],
			["spo2", "SpO₂", "%d" % spo2, Color(0.3, 0.9, 1.0), 0.0],
			["fr", "FR", "%d" % resp_rate, Color(1, 0.9, 0.3), -0.30]]
		for r in rows:
			var l := Label3D.new()
			l.text = "%s\n%s" % [r[1], r[2]]
			l.modulate = r[3]
			l.font_size = 48
			l.outline_size = 0
			l.pixel_size = size.y / 430.0
			l.shaded = false
			l.double_sided = false
			l.position = base + Vector3(size.x * 0.3, size.y * float(r[4]) * 0.95 - size.y * 0.02, 0.002)
			add_child(l)
			_labels[r[0]] = l
		var pa := Label3D.new()
		pa.text = "PNI %s" % bp
		pa.font_size = 32
		pa.pixel_size = size.y / 520.0
		pa.modulate = Color(0.9, 0.9, 0.9)
		pa.shaded = false
		pa.position = base + Vector3(-size.x * 0.12, size.y * 0.42, 0.002)
		add_child(pa)
		_labels["pa"] = pa
	_apply()


func _process(delta: float) -> void:
	if not powered:
		return
	_t += delta
	_mat.set_shader_parameter("sim_time", _t)
	if rhythm == 0 or rhythm == 3:
		var beat := int(_t * heart_rate / 60.0)
		if beat != _last_beat:
			_last_beat = beat
			if _beep_enabled and _is_player_near():
				Audio.play_3d("monitor_bipe", self, -14.0, 8.0)


func _is_player_near() -> bool:
	var p := get_tree().get_first_node_in_group("player") as Node3D
	return p != null and p.global_position.distance_to(global_position) < 9.0


func _apply() -> void:
	_mat.set_shader_parameter("powered", 1.0 if powered else 0.0)
	_mat.set_shader_parameter("heart_rate", heart_rate)
	_mat.set_shader_parameter("resp_rate", float(resp_rate))
	_mat.set_shader_parameter("rhythm", rhythm)
	for l in _labels.values():
		l.visible = powered


func _use_label() -> String:
	return "Desligar" if powered else "Ligar"


func use(_player: Node) -> void:
	powered = not powered
	_apply()
	Audio.play_3d("clique", self, -6.0)


func interact(_player: Node) -> void:
	var st := "LIGADO — traçado demonstrativo (sem paciente conectado)." if powered else "DESLIGADO."
	show_info("Estado: %s\nFC %d bpm · SpO₂ %d%% · FR %d irpm · PNI %s mmHg\n[i]Valores fictícios de demonstração.[/i]" % [st, heart_rate, spo2, resp_rate, bp])
