extends Control
## Tela de transição ("deslocamento" até a unidade) com carregamento em
## segundo plano da cena de destino.

const DICAS := [
	"Higienize as mãos antes e depois de cada contato com o paciente (F na pia).",
	"Sente-se ao computador (E) para acessar o prontuário eletrônico fictício e-PEP.",
	"Na sala vermelha, o desfibrilador pode ser ligado, carregado e descarregado com F.",
	"Use M para ver o mapa da unidade e P para o celular.",
	"Todo documento do jogo traz a marca SIMULAÇÃO — SEM VALIDADE CLÍNICA.",
]
const MIN_TIME := 1.5

var _path := ""
var _t := 0.0
var _bar: ProgressBar
var _done := false


func _ready() -> void:
	theme = UITheme.get_theme()
	set_anchors_preset(Control.PRESET_FULL_RECT)
	var bg := ColorRect.new()
	bg.color = Color(0.02, 0.08, 0.1)
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(bg)
	var c := CenterContainer.new()
	c.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(c)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 16)
	c.add_child(v)
	v.add_child(UITheme.label("Deslocando-se até a unidade…", 34))
	v.add_child(UITheme.label("UPA 24h Caruaru · Agreste de Pernambuco (representação fictícia)", 18, UITheme.TEXTO_SUAVE))
	_bar = ProgressBar.new()
	_bar.custom_minimum_size = Vector2(640, 18)
	_bar.show_percentage = false
	v.add_child(_bar)
	var tip := UITheme.label("Dica: " + DICAS.pick_random(), 16, UITheme.AMARELO)
	tip.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	tip.custom_minimum_size.x = 640
	v.add_child(tip)
	_path = GameState.pending_scene if GameState.pending_scene != "" else GameState.DEFAULT_UPA
	ResourceLoader.load_threaded_request(_path)


func _process(delta: float) -> void:
	if _done:
		return
	_t += delta
	var prog := []
	var st := ResourceLoader.load_threaded_get_status(_path, prog)
	var p: float = prog[0] if prog.size() > 0 else 0.0
	_bar.value = minf(p, _t / MIN_TIME) * 100.0
	if st == ResourceLoader.THREAD_LOAD_LOADED and _t >= MIN_TIME:
		_done = true
		get_tree().change_scene_to_packed(ResourceLoader.load_threaded_get(_path))
	elif st == ResourceLoader.THREAD_LOAD_FAILED or st == ResourceLoader.THREAD_LOAD_INVALID_RESOURCE:
		_done = true
		push_error("Falha ao carregar %s" % _path)
		GameState.return_to_main_menu()
