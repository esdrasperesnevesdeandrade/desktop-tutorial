class_name HUD
extends CanvasLayer
## Interface do plantão: relógio, local, mira, prompts, avisos, inventário
## (TAB), mapa (M), celular (P), voz (V), pausa (ESC) e prontuário (e-PEP).

var builder: UPABuilder

var _prompt: Label
var _crosshair: Control
var _clock: Label
var _clock_sub: Label
var _room: Label
var _toasts: VBoxContainer
var _info: PanelContainer
var _info_title: Label
var _info_text: RichTextLabel
var _inventory: PanelContainer
var _inv_list: VBoxContainer
var _map: PanelContainer
var _map_draw: Control
var _phone: PanelContainer
var _phone_body: VBoxContainer
var _pause: Control
var _pause_box: VBoxContainer
var _settings: SettingsPanel
var _pep: Control
var _consult: ConsultPanel
var _feedback: FeedbackPanel
var _classifier: LLMTopicClassifier
var _active: Label
var _fps: Label
var _open_panel: Control = null


func _ready() -> void:
	add_to_group("hud")
	layer = 5
	process_mode = Node.PROCESS_MODE_ALWAYS
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.theme = UITheme.get_theme()
	add_child(root)

	# Mira
	_crosshair = Control.new()
	_crosshair.set_anchors_preset(Control.PRESET_CENTER)
	_crosshair.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_crosshair.draw.connect(func():
		_crosshair.draw_circle(Vector2.ZERO, 3.0, Color(1, 1, 1, 0.85))
		_crosshair.draw_arc(Vector2.ZERO, 5.5, 0, TAU, 24, Color(0, 0, 0, 0.35), 1.5))
	root.add_child(_crosshair)

	# Prompt de interação
	_prompt = UITheme.label("", 20)
	_prompt.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	_prompt.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_prompt.position = Vector2(-500, -170)
	_prompt.size = Vector2(1000, 40)
	_prompt.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.9))
	_prompt.add_theme_constant_override("outline_size", 6)
	root.add_child(_prompt)

	# Relógio do plantão (canto superior direito)
	var clock_panel := PanelContainer.new()
	clock_panel.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	clock_panel.position = Vector2(-290, 18)
	clock_panel.custom_minimum_size = Vector2(270, 0)
	root.add_child(clock_panel)
	var cv := VBoxContainer.new()
	cv.add_theme_constant_override("separation", 0)
	clock_panel.add_child(cv)
	var title := UITheme.label("PLANTÃO %s · DIA %d" % [GameState.shift_kind.to_upper(), GameState.shift_day], 13, UITheme.TEXTO_SUAVE)
	cv.add_child(title)
	_clock = UITheme.label("07:00", 40)
	cv.add_child(_clock)
	_clock_sub = UITheme.label("", 14, UITheme.TEXTO_SUAVE)
	cv.add_child(_clock_sub)
	var mode := UITheme.label("Modo %s" % ("estudante" if GameState.mode == GameState.Mode.ESTUDANTE else "plantonista"), 13, UITheme.AMARELO)
	cv.add_child(mode)

	# Local atual (superior esquerdo)
	_room = UITheme.label("", 22)
	_room.position = Vector2(24, 20)
	_room.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.8))
	_room.add_theme_constant_override("outline_size", 6)
	root.add_child(_room)
	var keys := UITheme.label("E interagir · F usar · TAB inventário · M mapa · P celular · V voz · L lanterna · ESC menu", 14, Color(1, 1, 1, 0.75))
	keys.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	keys.position = Vector2(24, -36)
	keys.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.8))
	keys.add_theme_constant_override("outline_size", 4)
	root.add_child(keys)
	_fps = UITheme.label("", 14, UITheme.VERDE)
	_fps.position = Vector2(24, 54)
	root.add_child(_fps)

	# Avisos (toasts)
	_toasts = VBoxContainer.new()
	_toasts.set_anchors_preset(Control.PRESET_CENTER_TOP)
	_toasts.position = Vector2(-330, 90)
	_toasts.custom_minimum_size = Vector2(660, 0)
	_toasts.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(_toasts)

	_active = UITheme.label("", 16, UITheme.AMARELO)
	_active.position = Vector2(24, 82)
	_active.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.85))
	_active.add_theme_constant_override("outline_size", 5)
	root.add_child(_active)
	_classifier = LLMTopicClassifier.new()
	add_child(_classifier)
	_build_info(root)
	_build_inventory(root)
	_build_map(root)
	_build_phone(root)
	_build_pause(root)

	GameState.minute_passed.connect(func(_m): _update_clock())
	GameState.notify.connect(toast)
	GameState.room_changed.connect(func(_id, n): _room.text = n)
	GameState.inventory_changed.connect(_refresh_inventory)
	Settings.changed.connect(func(): _fps.visible = Settings.show_fps)
	_fps.visible = Settings.show_fps
	_room.text = GameState.current_room_name
	_update_clock()


func bind_player(p: Player) -> void:
	p.focus_changed.connect(func(t): _prompt.text = t)


func _process(_delta: float) -> void:
	_update_active()
	if _fps.visible:
		_fps.text = "%d FPS" % Engine.get_frames_per_second()
	if _map.visible:
		_map_draw.queue_redraw()


func _update_clock() -> void:
	_clock.text = GameState.clock_text()
	_clock_sub.text = GameState.remaining_text()


# ------------------------------------------------------------------- avisos
func toast(text: String, kind: String = "info") -> void:
	var p := PanelContainer.new()
	var col: Color = {"aviso": Color(0.35, 0.22, 0.03, 0.92), "ok": Color(0.05, 0.3, 0.15, 0.92),
		"item": Color(0.07, 0.25, 0.35, 0.92)}.get(kind, UITheme.FUNDO)
	p.add_theme_stylebox_override("panel", UITheme.panel_style(col, 8))
	var l := UITheme.label(text, 17)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	p.add_child(l)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_toasts.add_child(p)
	if kind in ["item", "aviso"]:
		Audio.play_ui("notificacao", -10.0)
	# Limita a 4 avisos visíveis. remove_child é imediato; queue_free sozinho
	# só remove no fim do quadro e deixaria este laço infinito.
	while _toasts.get_child_count() > 4:
		var old := _toasts.get_child(0)
		_toasts.remove_child(old)
		old.queue_free()
	var tw := p.create_tween()
	tw.tween_interval(4.5)
	tw.tween_property(p, "modulate:a", 0.0, 0.6)
	tw.tween_callback(p.queue_free)


# ------------------------------------------------------------- ficha de info
func _build_info(root: Control) -> void:
	_info = PanelContainer.new()
	_info.set_anchors_preset(Control.PRESET_CENTER_RIGHT)
	_info.position = Vector2(-470, -160)
	_info.custom_minimum_size = Vector2(440, 0)
	_info.visible = false
	root.add_child(_info)
	var v := VBoxContainer.new()
	_info.add_child(v)
	_info_title = UITheme.label("", 24, UITheme.AMARELO)
	v.add_child(_info_title)
	_info_text = RichTextLabel.new()
	_info_text.bbcode_enabled = true
	_info_text.fit_content = true
	_info_text.custom_minimum_size = Vector2(410, 0)
	_info_text.add_theme_font_size_override("normal_font_size", 17)
	_info_text.add_theme_font_size_override("italics_font_size", 15)
	v.add_child(_info_text)
	v.add_child(UITheme.label("(a ficha fecha sozinha)", 12, UITheme.TEXTO_SUAVE))


func show_info(title: String, text: String) -> void:
	_info_title.text = title
	_info_text.text = text
	_info.visible = true
	_info.modulate.a = 1.0
	var tw := _info.create_tween()
	tw.tween_interval(7.0)
	tw.tween_property(_info, "modulate:a", 0.0, 0.5)
	tw.tween_callback(func(): _info.visible = false)


# ---------------------------------------------------------------- inventário
func _build_inventory(root: Control) -> void:
	_inventory = _modal(root, "Inventário — itens de bolso", Vector2(520, 420))
	_inv_list = _inventory.get_meta("body")
	_refresh_inventory()


func _refresh_inventory() -> void:
	for c in _inv_list.get_children():
		c.queue_free()
	_inv_list.add_child(UITheme.label("Jaleco · Crachá de identificação (fictício) · Caneta", 15, UITheme.TEXTO_SUAVE))
	if GameState.inventory.is_empty():
		_inv_list.add_child(UITheme.label("Nenhum equipamento coletado ainda.\nProcure estetoscópio, oxímetro, termômetro…\nnos consultórios e na classificação de risco.", 17))
	for it in GameState.inventory:
		var l := UITheme.label("• %s" % it.nome, 19, UITheme.AMARELO)
		_inv_list.add_child(l)
		var d := UITheme.label(it.descricao, 15, UITheme.TEXTO_SUAVE)
		d.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_inv_list.add_child(d)


# --------------------------------------------------------------------- mapa
func _build_map(root: Control) -> void:
	_map = _modal(root, "Mapa da unidade", Vector2(980, 600))
	var body: VBoxContainer = _map.get_meta("body")
	_map_draw = Control.new()
	_map_draw.custom_minimum_size = Vector2(940, 520)
	_map_draw.draw.connect(_draw_map)
	body.add_child(_map_draw)


func _draw_map() -> void:
	if builder == null:
		return
	var bb := Rect2()
	var first := true
	for id in builder.rooms:
		bb = builder.rooms[id]["rect"] if first else bb.merge(builder.rooms[id]["rect"])
		first = false
	bb = bb.grow(2.0)
	var area := _map_draw.size
	var s := minf(area.x / bb.size.x, area.y / bb.size.y)
	var off := (area - bb.size * s) * 0.5
	var tf := func(p: Vector2) -> Vector2: return off + (p - bb.position) * s
	var font := ThemeDB.fallback_font
	for id in builder.rooms:
		var r: Dictionary = builder.rooms[id]
		var rr: Rect2 = r["rect"]
		var col := Color(0.12, 0.3, 0.35)
		match r["tipo"]:
			"emergencia": col = Color(0.55, 0.12, 0.12)
			"observacao": col = Color(0.55, 0.45, 0.1)
			"circulacao": col = Color(0.15, 0.2, 0.22)
			"recepcao": col = Color(0.1, 0.35, 0.25)
		if id == GameState.current_room_id:
			col = col.lightened(0.35)
		var rect := Rect2(tf.call(rr.position), rr.size * s)
		_map_draw.draw_rect(rect, col)
		_map_draw.draw_rect(rect, Color(0.8, 0.9, 0.9), false, 1.5)
		var name_txt: String = r["nome"]
		var fs := 12 if rect.size.x > 60 else 10
		_map_draw.draw_string(font, rect.position + Vector2(4, 16), name_txt, HORIZONTAL_ALIGNMENT_LEFT, rect.size.x - 6, fs)
	for d in builder.doors.values():
		var dp: Vector2 = tf.call(Vector2(d.global_position.x, d.global_position.z))
		_map_draw.draw_circle(dp, 4, Color(0.95, 0.85, 0.4) if d.is_open else Color(0.6, 0.5, 0.3))
	var p := get_tree().get_first_node_in_group("player") as Player
	if p:
		var pp: Vector2 = tf.call(Vector2(p.global_position.x, p.global_position.z))
		var dir := p.look_dir()
		var f := Vector2(dir.x, dir.z).normalized()
		var side := Vector2(-f.y, f.x)
		_map_draw.draw_colored_polygon(PackedVector2Array([pp + f * 14, pp - f * 7 + side * 7, pp - f * 7 - side * 7]), Color(1, 1, 1))
		_map_draw.draw_string(font, pp + Vector2(10, -10), "Você", HORIZONTAL_ALIGNMENT_LEFT, -1, 13)
	_map_draw.draw_string(font, Vector2(8, area.y - 6),
			"Planta fictícia inspirada no programa de uma UPA porte III. Mapa de Pernambuco: Fase 5.",
			HORIZONTAL_ALIGNMENT_LEFT, -1, 12, UITheme.TEXTO_SUAVE)


# ------------------------------------------------------------------ celular
func _build_phone(root: Control) -> void:
	_phone = PanelContainer.new()
	_phone.set_anchors_preset(Control.PRESET_CENTER_RIGHT)
	_phone.position = Vector2(-380, -330)
	_phone.custom_minimum_size = Vector2(340, 660)
	_phone.add_theme_stylebox_override("panel", UITheme.panel_style(Color(0.02, 0.03, 0.04, 0.98), 28))
	_phone.visible = false
	root.add_child(_phone)
	_phone_body = VBoxContainer.new()
	_phone_body.add_theme_constant_override("separation", 10)
	_phone.add_child(_phone_body)
	_phone_home()


func _phone_clear() -> void:
	for c in _phone_body.get_children():
		c.queue_free()


func _phone_home() -> void:
	_phone_clear()
	_phone_body.add_child(UITheme.label("%s   ·   4G   ·   82%%" % GameState.clock_text(), 14, UITheme.TEXTO_SUAVE))
	_phone_body.add_child(UITheme.label(GameState.clock_text(), 54))
	_phone_body.add_child(UITheme.label("Celular do(a) Dr(a). Plantonista", 14, UITheme.TEXTO_SUAVE))
	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 10)
	grid.add_theme_constant_override("v_separation", 10)
	_phone_body.add_child(grid)
	var apps := [
		["Plantão PE", "Ofertas e agenda de plantões", ["Plantão atual: UPA 24h Caruaru (fictícia)", "Turno: %s (%s)" % [GameState.shift_kind, GameState.clock_text()], "Ofertas, agenda, histórico e avaliações chegam na Fase 4."]],
		["Mensagens", "Equipe e coordenação", ["Coordenação (personagem fictício): \"Bem-vindo(a) ao plantão! A sala vermelha está montada e conferida.\"", "Enfermagem: \"Doutor(a), sem pacientes na fila por enquanto.\"", "Chamados em tempo real chegam na Fase 2."]],
		["Banco", "Saldo virtual", ["Saldo: R$ 0,00 (moeda VIRTUAL do jogo)", "Recebimentos de plantão e extrato: Fase 4.", "Nenhum valor real é movimentado."]],
		["Mapa", "Municípios e UPAs", ["Mapa interativo de Pernambuco: Fase 5.", "Cadastro de UPAs em verificação (UPA_RESEARCH.md).", "Use M para o mapa desta unidade."]],
		["Educação", "Cursos e revisões", ["Cursos, revisões clínicas e certificados fictícios: Fase 4.", "Todo conteúdo clínico passará por revisão profissional."]],
		["Perfil", "Carreira e reputação", ["Nível: Médico(a) recém-formado(a)", "Reputação: —", "Plantões concluídos: 0"]],
	]
	for a in apps:
		var b := Button.new()
		b.text = "%s\n%s" % [a[0], a[1]]
		b.custom_minimum_size = Vector2(150, 90)
		b.add_theme_font_size_override("font_size", 14)
		b.pressed.connect(_phone_app.bind(a[0], a[2]))
		grid.add_child(b)
	_phone_body.add_child(UITheme.label("P ou ESC para guardar o celular", 12, UITheme.TEXTO_SUAVE))


func _phone_app(title: String, lines: Array) -> void:
	Audio.play_ui("clique")
	_phone_clear()
	_phone_body.add_child(UITheme.label(title, 28, UITheme.AMARELO))
	for ln in lines:
		var l := UITheme.label(str(ln), 16)
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.custom_minimum_size.x = 300
		_phone_body.add_child(l)
	_phone_body.add_child(UITheme.button("Voltar", _phone_home, 150))


# -------------------------------------------------------------------- pausa
func _build_pause(root: Control) -> void:
	_pause = ColorRect.new()
	(_pause as ColorRect).color = Color(0, 0, 0, 0.6)
	_pause.set_anchors_preset(Control.PRESET_FULL_RECT)
	_pause.visible = false
	root.add_child(_pause)
	var center := CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	_pause.add_child(center)
	var panel := PanelContainer.new()
	center.add_child(panel)
	_pause_box = VBoxContainer.new()
	_pause_box.add_theme_constant_override("separation", 12)
	panel.add_child(_pause_box)
	_pause_box.add_child(UITheme.label("Plantão pausado", 30))
	_pause_box.add_child(UITheme.button("Continuar plantão", toggle_pause))
	_pause_box.add_child(UITheme.button("Configurações", _show_settings))
	_pause_box.add_child(UITheme.button("Voltar ao menu principal", func(): GameState.return_to_main_menu()))
	_pause_box.add_child(UITheme.button("Sair do jogo", func(): GameState.quit_game()))
	_settings = SettingsPanel.new()
	_settings.visible = false
	center.add_child(_settings)
	_settings.closed.connect(func(): _settings.visible = false; panel.visible = true)
	_pause.set_meta("panel", panel)


func _show_settings() -> void:
	(_pause.get_meta("panel") as Control).visible = false
	_settings.visible = true


func is_paused() -> bool:
	return _pause.visible


func toggle_pause() -> void:
	if (_pep and _pep.visible) or is_consult_open():
		return
	_close_panels()
	_pause.visible = not _pause.visible
	_settings.visible = false
	(_pause.get_meta("panel") as Control).visible = true
	get_tree().paused = _pause.visible
	_set_mouse(_pause.visible)


# ------------------------------------------------------- painéis modais (TAB/M/P)
func _modal(root: Control, title: String, size: Vector2) -> PanelContainer:
	var p := PanelContainer.new()
	p.set_anchors_preset(Control.PRESET_CENTER)
	p.position = -size * 0.5
	p.custom_minimum_size = size
	p.visible = false
	root.add_child(p)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 8)
	p.add_child(v)
	v.add_child(UITheme.label(title, 26, UITheme.AMARELO))
	var body := VBoxContainer.new()
	v.add_child(body)
	p.set_meta("body", body)
	return p


func _toggle_panel(p: Control) -> void:
	var show := not p.visible
	_close_panels()
	p.visible = show
	_open_panel = p if show else null
	GameState.player_busy = show
	_set_mouse(show and p == _phone)


func _close_panels() -> void:
	for p in [_inventory, _map, _phone]:
		p.visible = false
	if _open_panel == _phone:
		_phone_home()
	if _open_panel != null:
		GameState.player_busy = false
	_open_panel = null


func _set_mouse(visible_cursor: bool) -> void:
	if DisplayServer.get_name() == "headless":
		return
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE if visible_cursor else Input.MOUSE_MODE_CAPTURED


func _unhandled_input(event: InputEvent) -> void:
	if (_pep and _pep.visible) or (_consult and _consult.visible) or (_feedback and _feedback.visible):
		return
	if event.is_action_pressed("menu"):
		if _open_panel:
			_close_panels()
			_set_mouse(false)
		else:
			toggle_pause()
		get_viewport().set_input_as_handled()
	elif get_tree().paused:
		return
	elif event.is_action_pressed("inventario"):
		_toggle_panel(_inventory)
	elif event.is_action_pressed("mapa"):
		_toggle_panel(_map)
	elif event.is_action_pressed("celular"):
		_toggle_panel(_phone)
	elif event.is_action_pressed("voz"):
		toast("Comunicação por voz: prevista para versão futura (reconhecimento de fala local). Use o teclado nos diálogos.", "info")
	elif event.is_action_pressed("captura_tela"):
		var img := get_viewport().get_texture().get_image()
		var path := "user://captura_%d.png" % Time.get_unix_time_from_system()
		img.save_png(path)
		toast("Captura salva em %s" % ProjectSettings.globalize_path(path), "ok")


# ---------------------------------------------------------------- prontuário
func open_pep(station: Node) -> void:
	if _pep == null:
		_pep = load("res://scenes/ui/pep_screen.tscn").instantiate()
		get_child(0).add_child(_pep)
		_pep.closed.connect(func():
			var p := get_tree().get_first_node_in_group("player")
			if p:
				p.stand_up())
	_close_panels()
	_pep.open(station)
	_crosshair.visible = false
	_prompt.visible = false
	_set_mouse(true)


func close_pep() -> void:
	if _pep:
		_pep.visible = false
	_crosshair.visible = true
	_prompt.visible = true


# --------------------------------------------------------------- atendimento
func is_consult_open() -> bool:
	return (_consult != null and _consult.visible) or (_feedback != null and _feedback.visible)


func open_consult(p: PatientNPC) -> void:
	if _consult == null:
		_consult = ConsultPanel.new()
		_consult.classifier = _classifier
		get_child(0).add_child(_consult)
		_consult.closed.connect(func():
			_consult.visible = false
			_end_modal())
		_consult.finalized.connect(func(res):
			if _feedback == null:
				_feedback = FeedbackPanel.new()
				get_child(0).add_child(_feedback)
				_feedback.closed.connect(_end_modal)
			_feedback.show_result(res, _consult.enc))
	_close_panels()
	_consult.open(p)
	GameState.player_busy = true
	_crosshair.visible = false
	_prompt.visible = false
	_set_mouse(true)


func _end_modal() -> void:
	GameState.player_busy = false
	_crosshair.visible = true
	_prompt.visible = true
	_set_mouse(false)


func _update_active() -> void:
	var dir := get_tree().get_first_node_in_group("patient_director") as PatientDirector
	if dir == null:
		_active.text = ""
		return
	var waiting := dir.medical_queue().size()
	var t := ""
	for p in dir.all_active():
		if p.state in ["em_consultorio", "chamado"]:
			t += "Em atendimento: %s (%s) · " % [p.display_name, p.encounter.id]
	if waiting > 0:
		t += "%d aguardando atendimento médico" % waiting
	_active.text = t
