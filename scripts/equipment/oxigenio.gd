extends Interactable
## Cilindro de O₂ com fluxômetro (0–15 L/min).

var flow := 0


func _use_label() -> String:
	return "Ajustar fluxo (%d L/min)" % flow


func use(_player: Node) -> void:
	flow = [0, 2, 5, 10, 15][([0, 2, 5, 10, 15].find(flow) + 1) % 5]
	toast("Fluxômetro de O₂: %d L/min%s" % [flow, " (fechado)" if flow == 0 else ""])
	Audio.play_3d("clique", self, -8.0)
