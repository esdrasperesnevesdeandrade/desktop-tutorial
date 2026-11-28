class_name FeedbackPanel
extends Control
## Avaliação educacional ao final de cada atendimento (critérios pré-definidos
## no caso; sem julgamento por IA generativa).

signal closed

const NAMES := {"anamnese": "Anamnese", "exame": "Exame físico", "hipotese": "Hipótese diagnóstica",
	"conduta": "Conduta", "desfecho": "Desfecho", "seguranca": "Segurança do paciente", "reavaliacao": "Reavaliação"}

var _box: VBoxContainer


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	theme = UITheme.get_theme()
	visible = false
	var dim := ColorRect.new()
	dim.color = Color(0, 0, 0, 0.6)
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(dim)
	var c := CenterContainer.new()
	c.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(c)
	var p := PanelContainer.new()
	p.custom_minimum_size = Vector2(1100, 760)
	p.add_theme_stylebox_override("panel", UITheme.panel_style(Color(0.03, 0.08, 0.1, 0.99), 10))
	c.add_child(p)
	var scroll := ScrollContainer.new()
	scroll.custom_minimum_size = Vector2(1080, 740)
	p.add_child(scroll)
	_box = VBoxContainer.new()
	_box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_box.add_theme_constant_override("separation", 8)
	scroll.add_child(_box)


func show_result(res: Dictionary, enc: Encounter) -> void:
	for ch in _box.get_children():
		ch.queue_free()
	var student := GameState.mode == GameState.Mode.ESTUDANTE
	_box.add_child(UITheme.label("Avaliação do atendimento — %s" % res.titulo, 26))
	_box.add_child(UITheme.label("%s · senha %s · desfecho: %s" % [enc.patient_name, enc.id,
		{"alta": "alta", "observacao": "observação", "transferencia": "transferência"}.get(enc.disposition, "—")], 15, UITheme.TEXTO_SUAVE))
	var top := HBoxContainer.new()
	top.add_theme_constant_override("separation", 30)
	_box.add_child(top)
	var col := UITheme.VERDE if res.pontuacao >= 70 else (UITheme.AMARELO if res.pontuacao >= 50 else UITheme.VERMELHO)
	top.add_child(UITheme.label("%d/100" % res.pontuacao, 54, col))
	var tv := VBoxContainer.new()
	top.add_child(tv)
	tv.add_child(UITheme.label(res.conceito, 26, col))
	tv.add_child(UITheme.label("Reputação: %+d · Remuneração virtual: contabilizada no fim do plantão (Fase 4)" % res.reputacao, 15))
	tv.add_child(UITheme.label("Espera: %d min (alvo %d) · Duração do atendimento: %d min · Reavaliou: %s" % [res.espera_min,
		res.espera_alvo_min, res.duracao_min, "sim" if res.reavaliou else "não"], 15))
	var grid := GridContainer.new()
	grid.columns = 3
	grid.add_theme_constant_override("h_separation", 14)
	_box.add_child(grid)
	for k in NAMES:
		grid.add_child(UITheme.label(NAMES[k], 15))
		var bar := ProgressBar.new()
		bar.max_value = res.pesos[k]
		bar.value = res.categorias[k]
		bar.show_percentage = false
		bar.custom_minimum_size = Vector2(380, 16)
		var frac: float = float(res.categorias[k]) / float(res.pesos[k])
		var fill := StyleBoxFlat.new()
		fill.bg_color = UITheme.VERDE if frac >= 0.8 else (UITheme.AMARELO if frac >= 0.5 else UITheme.VERMELHO)
		fill.set_corner_radius_all(4)
		var back := StyleBoxFlat.new()
		back.bg_color = Color(0.15, 0.2, 0.22)
		back.set_corner_radius_all(4)
		bar.add_theme_stylebox_override("fill", fill)
		bar.add_theme_stylebox_override("background", back)
		grid.add_child(bar)
		grid.add_child(UITheme.label("%d/%d" % [roundi(res.categorias[k]), res.pesos[k]], 15))
	_section("Decisões adequadas", res.adequadas, UITheme.VERDE)
	_section("Decisões que merecem revisão", res.revisar, UITheme.AMARELO)
	if student:
		_section("Oportunidades de aprendizado", res.aprendizado, Color(0.6, 0.85, 1.0))
	else:
		_section("Referência", ["Diagnóstico de referência: " + res.diagnostico_referencia], Color(0.6, 0.85, 1.0))
	var w := UITheme.label("Conteúdo clínico FICTÍCIO e demonstrativo, %s de validação por profissional habilitado. Não use como referência para decisões reais." % res.validacao_conteudo, 13, UITheme.VERMELHO)
	w.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_box.add_child(w)
	var b := UITheme.button("Continuar plantão", func(): visible = false; closed.emit(), 260)
	_box.add_child(b)
	visible = true
	b.grab_focus.call_deferred()


func _section(title: String, items: Array, color: Color) -> void:
	_box.add_child(UITheme.label(title, 20, color))
	if items.is_empty():
		_box.add_child(UITheme.label("—", 15))
	for it in items:
		var l := UITheme.label("• " + str(it), 15)
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.custom_minimum_size.x = 1040
		_box.add_child(l)
