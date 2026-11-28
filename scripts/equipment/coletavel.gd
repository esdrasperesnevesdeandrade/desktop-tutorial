extends Interactable
## Item de mão que vai para o inventário (estetoscópio, oxímetro…).

func _primary_label() -> String:
	return "Pegar"


func interact(_player: Node) -> void:
	if GameState.add_item(item_id, display_name, description):
		visible = false
		collision_layer = 0
		remove_from_group("interactable")
		Audio.play_ui("clique")
	else:
		toast("Você já possui: %s." % display_name)


func get_prompt(_player: Node) -> String:
	return "[E] Pegar — %s" % display_name
