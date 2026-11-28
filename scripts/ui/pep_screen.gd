extends Control
## e-PEP: prontuário eletrônico FICTÍCIO exibido ao sentar no computador.
## Fase 1: estrutura completa da interface (fila, prontuário, exames,
## documentos). O preenchimento com pacientes reais do jogo chega na Fase 2.
## Todo documento traz a marca "SIMULAÇÃO — SEM VALIDADE CLÍNICA".

signal closed

const WATERMARK := "SIMULAÇÃO — SEM VALIDADE CLÍNICA"
const CAMPOS := [
	["Identificação (fictícia)", false], ["Classificação de risco", false], ["Queixa principal", false],
	["Anamnese", true], ["Antecedentes", true], ["Alergias", false], ["Medicamentos em uso", false],
	["Exame físico", true], ["Sinais vitais", false], ["Hipóteses diagnósticas", true],
	["Exames solicitados", true], ["Prescrição", true], ["Evolução", true], ["Reavaliação", true],
	["Desfecho", false],
]
const DOCS := ["Receituário", "Solicitação de exames", "Atestado", "Encaminhamento", "Alta médica",
	"Solicitação de transferência"]

var _station: Node
var _clock: Label
var _doc_preview: RichTextLabel


func _ready() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	theme = UITheme.get_theme()
	visible = false
	var bg := ColorRect.new()
	bg.color = Color(0, 0, 0, 0.55)
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(bg)
	var margin := MarginContainer.new()
	margin.set_anchors_preset(Control.PRESET_FULL_RECT)
	for s in ["left", "right", "top", "bottom"]:
		margin.add_theme_constant_override("margin_" + s, 60)
	add_child(margin)
	var screen := PanelContainer.new()
	screen.add_theme_stylebox_override("panel", UITheme.panel_style(Color(0.93, 0.95, 0.96), 6))
	margin.add_child(screen)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 6)
	screen.add_child(v)

	var head := PanelContainer.new()
	head.add_theme_stylebox_override("panel", UITheme.panel_style(UITheme.PETROLEO, 4))
	v.add_child(head)
	var hh := HBoxContainer.new()
	head.add_child(hh)
	var t := UITheme.label("e-PEP  ·  Prontuário Eletrônico da UPA (sistema fictício)", 20)
	t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	hh.add_child(t)
	_clock = UITheme.label("", 18, UITheme.AMARELO)
	hh.add_child(_clock)
	var wm := UITheme.label(WATERMARK, 15, UITheme.VERMELHO)
	wm.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(wm)

	var tabs := TabContainer.new()
	tabs.size_flags_vertical = Control.SIZE_EXPAND_FILL
	tabs.add_theme_stylebox_override("panel", UITheme.panel_style(Color(0.98, 0.99, 0.99), 4))
	v.add_child(tabs)
	tabs.add_child(_tab_fila())
	tabs.add_child(_tab_prontuario())
	tabs.add_child(_tab_exames())
	tabs.add_child(_tab_documentos())

	var foot := HBoxContainer.new()
	v.add_child(foot)
	var info := UITheme.label("Usuário: Médico(a) plantonista · CRM fictício: SIM-0000/PE · Não utilize dados reais de pacientes.", 13, Color(0.25, 0.3, 0.32))
	info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	foot.add_child(info)
	foot.add_child(UITheme.button("Levantar (ESC)", func(): closed.emit(), 200))


func open(station: Node) -> void:
	_station = station
	visible = true
	_clock.text = GameState.clock_text()


func _process(_d: float) -> void:
	if visible:
		_clock.text = "%s · %s" % [GameState.current_room_name, GameState.clock_text()]


func _unhandled_input(event: InputEvent) -> void:
	if visible and event.is_action_pressed("menu"):
		closed.emit()
		get_viewport().set_input_as_handled()


func _dark(text: String, size := 16) -> Label:
	return UITheme.label(text, size, Color(0.12, 0.16, 0.18))


func _tab_fila() -> Control:
	var v := VBoxContainer.new()
	v.name = "Fila de atendimento"
	var grid := GridContainer.new()
	grid.columns = 5
	grid.add_theme_constant_override("h_separation", 40)
	for h in ["Senha", "Paciente", "Classificação", "Queixa", "Espera"]:
		grid.add_child(_dark(h, 17))
	v.add_child(grid)
	v.add_child(HSeparator.new())
	v.add_child(_dark("Nenhum paciente classificado aguardando atendimento médico.", 18))
	var leg := HBoxContainer.new()
	leg.add_theme_constant_override("separation", 18)
	for c in [["Vermelho — emergência", UITheme.VERMELHO], ["Laranja — muito urgente", Color(0.95, 0.5, 0.1)],
			["Amarelo — urgente", UITheme.AMARELO], ["Verde — pouco urgente", UITheme.VERDE], ["Azul — não urgente", UITheme.AZUL]]:
		leg.add_child(UITheme.label("■ " + c[0], 14, c[1]))
	v.add_child(leg)
	v.add_child(_dark("Os pacientes NPC, a classificação de risco e as filas dinâmicas chegam na Fase 2.\nAs cores seguem a lógica de sistemas de classificação de risco por prioridade; o protocolo exato será definido com revisão profissional.", 14))
	return v


func _tab_prontuario() -> Control:
	var scroll := ScrollContainer.new()
	scroll.name = "Prontuário"
	var v := VBoxContainer.new()
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(v)
	v.add_child(_dark("Selecione um paciente na fila para iniciar o atendimento. Campos bloqueados nesta versão.", 15))
	var grid := GridContainer.new()
	grid.columns = 2
	grid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.add_child(grid)
	for c in CAMPOS:
		var l := _dark(c[0], 15)
		l.custom_minimum_size.x = 240
		grid.add_child(l)
		var f: Control
		if c[1]:
			var te := TextEdit.new()
			te.custom_minimum_size = Vector2(700, 54)
			te.editable = false
			te.placeholder_text = "—"
			f = te
		else:
			var le := LineEdit.new()
			le.custom_minimum_size = Vector2(700, 32)
			le.editable = false
			le.placeholder_text = "—"
			f = le
		f.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		grid.add_child(f)
	return scroll


func _tab_exames() -> Control:
	var v := VBoxContainer.new()
	v.name = "Exames"
	v.add_child(_dark("Exames disponíveis na unidade (tempos simulados na Fase 3):", 17))
	for e in ["Hemograma", "Glicemia", "Eletrólitos", "Função renal", "Marcadores cardíacos", "Gasometria",
			"Exame de urina", "Eletrocardiograma", "Radiografia"]:
		v.add_child(_dark("☐ " + e, 15))
	v.add_child(_dark("Nenhum exame solicitado.", 15))
	return v


func _tab_documentos() -> Control:
	var h := HBoxContainer.new()
	h.name = "Documentos"
	var left := VBoxContainer.new()
	h.add_child(left)
	for d in DOCS:
		left.add_child(UITheme.button(d, _preview_doc.bind(d), 260))
	_doc_preview = RichTextLabel.new()
	_doc_preview.bbcode_enabled = true
	_doc_preview.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_doc_preview.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_doc_preview.add_theme_color_override("default_color", Color(0.1, 0.12, 0.13))
	_doc_preview.add_theme_stylebox_override("normal", UITheme.panel_style(Color(1, 1, 1), 2))
	h.add_child(_doc_preview)
	_preview_doc(DOCS[0])
	return h


func _preview_doc(kind: String) -> void:
	_doc_preview.text = ("[center][color=#c62828][b]%s[/b][/color][/center]\n\n[center][b]%s[/b][/center]\n"
		+ "UPA 24h (unidade fictícia) — Plantão PE\n\nPaciente: ____________________ (fictício)\nData: __/__/____   Hora: %s\n\n"
		+ "[i]Modelo de documento. Disponível para preenchimento quando houver paciente em atendimento (Fase 2).[/i]\n\n\n"
		+ "______________________________\nMédico(a) plantonista — CRM fictício SIM-0000/PE\n(sem assinatura real)\n\n"
		+ "[center][color=#c62828][b]%s[/b][/color][/center]") % [WATERMARK, kind.to_upper(), GameState.clock_text(), WATERMARK]
