extends Interactable

func _use_label() -> String:
	return "Beber água"


func use(_player: Node) -> void:
	toast("Você bebeu um copo d'água. Hidrate-se durante o plantão!", "ok")
