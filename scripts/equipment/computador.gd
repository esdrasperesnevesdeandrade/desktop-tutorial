extends Interactable
## Estação de trabalho com o prontuário eletrônico fictício (e-PEP).
## E → sentar e usar o computador. ESC/E dentro da tela → levantar.

const PEP_SCENE := "res://scenes/ui/pep_screen.tscn"
var _screen_mat := StandardMaterial3D.new()


func _setup() -> void:
	_screen_mat.albedo_color = Color(0.08, 0.3, 0.45)
	_screen_mat.emission_enabled = true
	_screen_mat.emission = Color(0.1, 0.35, 0.5)
	_screen_mat.emission_energy_multiplier = 1.2
	var q := make_screen_quad("screen", _screen_mat)
	if q:
		var l := Label3D.new()
		l.text = "e-PEP\nSIMULAÇÃO"
		l.font_size = 48
		l.pixel_size = 0.0012
		l.outline_size = 0
		l.shaded = false
		l.position = q.position + Vector3(0, 0, 0.002)
		add_child(l)


func _primary_label() -> String:
	return "Sentar e usar computador"


## Posição/orientação do jogador sentado (lado +Z local, olhando para -Z).
func seat_transform() -> Transform3D:
	var t := global_transform
	var pos := t * Vector3(0, 0, 0.62)
	var basis := Basis(Vector3.UP, global_rotation.y)
	return Transform3D(basis, pos)


func interact(player: Node) -> void:
	if player and player.has_method("sit_at"):
		player.sit_at(self)
