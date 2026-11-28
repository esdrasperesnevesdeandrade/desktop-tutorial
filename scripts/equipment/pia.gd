extends Interactable
## Pia: higienização das mãos (contabilizada para segurança do paciente na Fase 2).

func _use_label() -> String:
	return "Higienizar as mãos"


func use(_player: Node) -> void:
	GameState.set_meta("ultima_higiene_maos", GameState.elapsed_minutes)
	toast("Mãos higienizadas. (Os 5 momentos da higiene das mãos serão avaliados nos atendimentos.)", "ok")
