extends Interactable
## Negatoscópio: liga/desliga o painel luminoso.

var on := false
var _quad: MeshInstance3D
var _mat := StandardMaterial3D.new()


func _setup() -> void:
	_mat.emission_enabled = true
	_mat.albedo_color = Color(0.9, 0.95, 1.0)
	_quad = make_screen_quad("screen", _mat)
	_refresh()


func _use_label() -> String:
	return "Desligar" if on else "Ligar"


func use(_player: Node) -> void:
	on = not on
	_refresh()
	Audio.play_3d("clique", self, -6.0)


func _refresh() -> void:
	_mat.emission = Color(0.85, 0.92, 1.0) if on else Color.BLACK
	_mat.emission_energy_multiplier = 2.5 if on else 0.0
