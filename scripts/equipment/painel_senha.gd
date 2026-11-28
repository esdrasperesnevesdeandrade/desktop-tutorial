extends Interactable
## Painel de chamada de senhas (TV da sala de espera).

var _label: Label3D


func _setup() -> void:
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0.03, 0.12, 0.22)
	m.emission_enabled = true
	m.emission = Color(0.03, 0.12, 0.22)
	var q := make_screen_quad("screen", m)
	if q:
		_label = Label3D.new()
		_label.text = "SENHA\nA 012\nCLASSIFICAÇÃO"
		_label.font_size = 64
		_label.pixel_size = 0.0018
		_label.outline_size = 0
		_label.shaded = false
		_label.modulate = Color(1, 1, 1)
		_label.position = q.position + Vector3(0, 0, 0.002)
		add_child(_label)
