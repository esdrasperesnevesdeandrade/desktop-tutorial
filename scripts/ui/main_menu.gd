extends Control
## Menu principal: Novo Plantão, Continuar, Configurações, Sobre e Sair.

const BG := "res://assets/textures/ui/menu_fundo.png"

var _main: VBoxContainer
var _new_shift: PanelContainer
var _settings: SettingsPanel
var _about: PanelContainer
var _turno := "diurno"
var _modo := GameState.Mode.ESTUDANTE


func _ready() -> void:
	theme = UITheme.get_theme()
	set_anchors_preset(Control.PRESET_FULL_RECT)
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	GameState.shift_running = false
	GameState.player_busy = false
	var bg := TextureRect.new()
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	bg.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	bg.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	if ResourceLoader.exists(BG):
		bg.texture = load(BG)
	else:
		bg.texture = load("res://assets/textures/ui/gradiente_menu.png")
	add_child(bg)
	var shade := ColorRect.new()
	shade.set_anchors_preset(Control.PRESET_FULL_RECT)
	shade.color = Color(0.01, 0.06, 0.08, 0.55)
	add_child(shade)

	var left := MarginContainer.new()
	left.set_anchors_preset(Control.PRESET_LEFT_WIDE)
	left.add_theme_constant_override("margin_left", 90)
	left.add_theme_constant_override("margin_top", 110)
	add_child(left)
	_main = VBoxContainer.new()
	_main.add_theme_constant_override("separation", 14)
	left.add_child(_main)
	_main.add_child(UITheme.label("PLANTÃO PE", 72))
	_main.add_child(UITheme.label("Simulador Médico 3D", 30, UITheme.TEXTO_SUAVE))
	var sp := Control.new()
	sp.custom_minimum_size.y = 30
	_main.add_child(sp)
	var b_new := UITheme.button("Novo Plantão", _open_new_shift, 340)
	b_new.name = "BotaoNovoPlantao"
	_main.add_child(b_new)
	var cont := UITheme.button("Continuar carreira", func(): pass, 340)
	cont.disabled = true
	cont.tooltip_text = "Sistema de salvamento de carreira: Fase 4"
	_main.add_child(cont)
	_main.add_child(UITheme.button("Configurações", _open_settings, 340))
	_main.add_child(UITheme.button("Sobre e créditos", _open_about, 340))
	_main.add_child(UITheme.button("Sair", func(): GameState.quit_game(), 340))
	_focus_later(b_new)

	var foot := UITheme.label("Jogo FICTÍCIO e educativo. Não é produto oficial do SUS, do Ministério da Saúde nem do Governo de Pernambuco.\nConteúdo clínico demonstrativo, pendente de validação profissional — não utilize para decisões reais.   v%s" % ProjectSettings.get_setting("application/config/version"), 14, UITheme.TEXTO_SUAVE)
	foot.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	foot.position = Vector2(90, -70)
	add_child(foot)

	_build_new_shift()
	_build_about()
	_settings = SettingsPanel.new()
	_settings.visible = false
	_settings.set_anchors_preset(Control.PRESET_CENTER)
	add_child(_settings)
	_settings.closed.connect(_back)


func _focus_later(c: Control) -> void:
	await get_tree().process_frame
	if is_instance_valid(c) and c.is_inside_tree() and c.is_visible_in_tree():
		c.grab_focus()


func _panel(title: String) -> Array:
	var p := PanelContainer.new()
	p.visible = false
	p.set_anchors_preset(Control.PRESET_CENTER_RIGHT)
	p.position = Vector2(-760, -300)
	p.custom_minimum_size = Vector2(660, 0)
	add_child(p)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 12)
	p.add_child(v)
	v.add_child(UITheme.label(title, 30))
	return [p, v]


func _build_new_shift() -> void:
	var r := _panel("Novo plantão")
	_new_shift = r[0]
	var v: VBoxContainer = r[1]
	v.add_child(UITheme.label("Unidade", 16, UITheme.TEXTO_SUAVE))
	var upa := OptionButton.new()
	upa.add_item("UPA 24h Caruaru — Agreste (representação fictícia)")
	upa.add_item("UPA Imbiribeira — Recife (Fase 5)")
	upa.add_item("UPA Porto de Galinhas — Ipojuca (Fase 5)")
	upa.set_item_disabled(1, true)
	upa.set_item_disabled(2, true)
	v.add_child(upa)
	v.add_child(UITheme.label("Turno", 16, UITheme.TEXTO_SUAVE))
	var turno := OptionButton.new()
	turno.add_item("Diurno — 07:00 às 19:00")
	turno.add_item("Noturno — 19:00 às 07:00")
	turno.item_selected.connect(func(i): _turno = "diurno" if i == 0 else "noturno")
	v.add_child(turno)
	v.add_child(UITheme.label("Modo de jogo", 16, UITheme.TEXTO_SUAVE))
	var modo := OptionButton.new()
	modo.add_item("Estudante — dicas, explicações e feedback educacional")
	modo.add_item("Plantonista — menos orientações, mais autonomia")
	modo.item_selected.connect(func(i): _modo = GameState.Mode.ESTUDANTE if i == 0 else GameState.Mode.PLANTONISTA)
	v.add_child(modo)
	var note := UITheme.label("Nesta versão (Fase 1) você explora a unidade, abre portas, manuseia equipamentos e acessa o e-PEP. Pacientes chegam na Fase 2.", 15, UITheme.AMARELO)
	note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	v.add_child(note)
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 12)
	v.add_child(h)
	h.add_child(UITheme.button("Voltar", _back, 200))
	var go := UITheme.button("Iniciar plantão", func(): GameState.start_new_shift(_turno, _modo), 260)
	go.name = "BotaoIniciar"
	h.add_child(go)


func _build_about() -> void:
	var r := _panel("Sobre o Plantão PE")
	_about = r[0]
	var v: VBoxContainer = r[1]
	var t := RichTextLabel.new()
	t.bbcode_enabled = true
	t.fit_content = true
	t.custom_minimum_size = Vector2(620, 0)
	t.text = ("Simulador educativo em primeira pessoa ambientado em Unidades de Pronto Atendimento de Pernambuco.\n\n"
		+ "[b]Aviso[/b]: unidades, plantas, personagens, pacientes, documentos e valores são FICTÍCIOS ou representações plausíveis. "
		+ "Dados institucionais reais só são exibidos após verificação em fonte oficial (ver UPA_RESEARCH.md).\n\n"
		+ "[b]Conteúdo clínico[/b]: demonstrativo e pendente de revisão por profissionais habilitados (CLINICAL_VALIDATION.md).\n\n"
		+ "[b]Recursos[/b]: modelos 3D, texturas e sons originais gerados proceduralmente para este projeto (ASSET_LICENSES.md). "
		+ "Motor Godot Engine (licença MIT).")
	v.add_child(t)
	v.add_child(UITheme.button("Voltar", _back, 200))


func _open_new_shift() -> void:
	_main.visible = false
	_new_shift.visible = true


func _open_settings() -> void:
	_main.visible = false
	_settings.visible = true


func _open_about() -> void:
	_main.visible = false
	_about.visible = true


func _back() -> void:
	for p in [_new_shift, _settings, _about]:
		p.visible = false
	_main.visible = true
