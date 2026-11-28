extends Interactable
## Carro de emergência: inventário demonstrativo por gaveta.
## Conteúdo ILUSTRATIVO; a lista oficial deve seguir protocolo institucional
## revisado (ver CLINICAL_VALIDATION.md).

const GAVETAS := [
	"Gaveta 1 — Medicações de emergência (lista ilustrativa, pendente de validação)",
	"Gaveta 2 — Material de via aérea: laringoscópio, lâminas, tubos, fio-guia",
	"Gaveta 3 — Acesso venoso: cateteres, equipos, seringas, garrote",
	"Gaveta 4 — Soluções: soro fisiológico, Ringer lactato",
	"Gaveta 5 — Diversos: luvas, gazes, eletrodos, pás adesivas",
]
var _drawer := 0


func _use_label() -> String:
	return "Abrir próxima gaveta"


func use(_player: Node) -> void:
	toast(GAVETAS[_drawer])
	_drawer = (_drawer + 1) % GAVETAS.size()


func interact(_player: Node) -> void:
	show_info("Conteúdo:\n• " + "\n• ".join(GAVETAS) + "\n\nLacre conferido no início do plantão (checklist na Fase 3).")
