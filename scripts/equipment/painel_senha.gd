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
		_label.text = "AGUARDE\nSUA SENHA"
		_label.font_size = 64
		_label.pixel_size = 0.0018
		_label.outline_size = 0
		_label.shaded = false
		_label.modulate = Color(1, 1, 1)
		_label.position = q.position + Vector3(0, 0, 0.002)
		add_child(_label)


## Mostra a chamada de uma senha (com cor da classificação) e emite o bipe.
func show_call(ticket: String, room_name: String, risk: String) -> void:
	if _label == null:
		return
	_label.text = "SENHA\n%s\n%s" % [ticket, room_name.to_upper()]
	_label.modulate = MedicalData.RISK_COLORS.get(risk, Color.WHITE).lightened(0.3)
	Audio.play_3d("notificacao", self, 2.0, 25.0)
