class_name ConsultPanel
extends Control
## Tela de atendimento ao paciente: conversa (anamnese com perguntas livres),
## exame físico, exames complementares, hipóteses, prescrição/conduta e
## desfecho. O relógio do plantão continua correndo: tempo é parte do jogo.

signal closed
signal finalized(result: Dictionary)

const BG := Color(0.95, 0.96, 0.97)
const INK := Color(0.1, 0.13, 0.15)
const SOFT := Color(0.3, 0.36, 0.4)

var patient: PatientNPC
var enc: Encounter
var classifier: LLMTopicClassifier

var _title: Label
var _sub: Label
var _clock: Label
var _vitals: RichTextLabel
var _side_info: RichTextLabel
var _chat: RichTextLabel
var _input: LineEdit
var _exam_log: RichTextLabel
var _lab_checks: Dictionary = {}
var _lab_status: RichTextLabel
var _hyp_list: ItemList
var _hyp_ids: Array[String] = []
var _rx_list: ItemList
var _rx_ids: Array[String] = []
var _rx_desc: Label
var _rx_done: RichTextLabel
var _dest := ""
var _dest_buttons: Dictionary = {}
var _notes: TextEdit
var _confirm: Button
var _tabs: TabContainer
var _busy := false


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	theme = UITheme.get_theme()
	visible = false
	var dim := ColorRect.new()
	dim.color = Color(0, 0, 0, 0.45)
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(dim)
	var m := MarginContainer.new()
	m.set_anchors_preset(Control.PRESET_FULL_RECT)
	for s in ["left", "right", "top", "bottom"]:
		m.add_theme_constant_override("margin_" + s, 36)
	add_child(m)
	var panel := PanelContainer.new()
	panel.add_theme_stylebox_override("panel", UITheme.panel_style(BG, 8))
	m.add_child(panel)
	var root := VBoxContainer.new()
	root.add_theme_constant_override("separation", 6)
	panel.add_child(root)
	# Cabeçalho
	var head := PanelContainer.new()
	head.add_theme_stylebox_override("panel", UITheme.panel_style(UITheme.PETROLEO, 4))
	root.add_child(head)
	var hh := HBoxContainer.new()
	head.add_child(hh)
	var hv := VBoxContainer.new()
	hv.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	hh.add_child(hv)
	_title = UITheme.label("", 22)
	hv.add_child(_title)
	_sub = UITheme.label("", 14, UITheme.TEXTO_SUAVE)
	hv.add_child(_sub)
	_clock = UITheme.label("", 20, UITheme.AMARELO)
	hh.add_child(_clock)
	var warn := UITheme.label("Caso clínico FICTÍCIO · conteúdo demonstrativo PENDENTE de validação profissional · SIMULAÇÃO — SEM VALIDADE CLÍNICA", 13, Color(0.7, 0.1, 0.1))
	warn.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	root.add_child(warn)
	# Corpo: lateral + abas
	var body := HBoxContainer.new()
	body.size_flags_vertical = Control.SIZE_EXPAND_FILL
	body.add_theme_constant_override("separation", 10)
	root.add_child(body)
	var side := VBoxContainer.new()
	side.custom_minimum_size.x = 300
	body.add_child(side)
	side.add_child(_dark("Sinais vitais registrados", 17))
	_vitals = _rich(150)
	side.add_child(_vitals)
	side.add_child(_dark("Resumo do atendimento", 17))
	_side_info = _rich(300)
	_side_info.size_flags_vertical = Control.SIZE_EXPAND_FILL
	side.add_child(_side_info)
	_tabs = TabContainer.new()
	_tabs.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_tabs.add_theme_stylebox_override("panel", UITheme.panel_style(Color(1, 1, 1), 4))
	_tabs.add_theme_font_size_override("font_size", 16)
	body.add_child(_tabs)
	_tabs.add_child(_tab_conversa())
	_tabs.add_child(_tab_exame())
	_tabs.add_child(_tab_exames())
	_tabs.add_child(_tab_hipoteses())
	_tabs.add_child(_tab_prescricao())
	_tabs.add_child(_tab_desfecho())
	var foot := HBoxContainer.new()
	root.add_child(foot)
	var hint := _dark("ESC fecha a tela; o atendimento continua aberto e o paciente aguarda. O relógio não para.", 13)
	hint.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	foot.add_child(hint)
	foot.add_child(UITheme.button("Fechar (ESC)", func(): closed.emit(), 180))


func _dark(text: String, size := 15) -> Label:
	return UITheme.label(text, size, INK)


func _rich(min_h: int) -> RichTextLabel:
	var r := RichTextLabel.new()
	r.bbcode_enabled = true
	r.scroll_following = true
	r.custom_minimum_size = Vector2(0, min_h)
	r.add_theme_color_override("default_color", INK)
	r.add_theme_font_size_override("normal_font_size", 15)
	r.add_theme_font_size_override("bold_font_size", 15)
	r.add_theme_stylebox_override("normal", UITheme.panel_style(Color(0.9, 0.92, 0.93), 4))
	return r


func _style_list(l: ItemList) -> void:
	var sel := UITheme.panel_style(UITheme.PETROLEO_CLARO, 3)
	for st in ["selected", "selected_focus", "cursor", "cursor_unfocused"]:
		l.add_theme_stylebox_override(st, sel)
	l.add_theme_color_override("font_selected_color", Color.WHITE)
	l.add_theme_color_override("font_hovered_color", INK)


func _student() -> bool:
	return GameState.mode == GameState.Mode.ESTUDANTE


func _tip(text: String) -> Label:
	var l := _dark("💡 " + text if _student() else "", 13)
	l.add_theme_color_override("font_color", Color(0.1, 0.35, 0.45))
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.visible = _student()
	return l


# ------------------------------------------------------------------- abas
func _tab_conversa() -> Control:
	var v := VBoxContainer.new()
	v.name = "Conversa"
	_chat = _rich(260)
	_chat.size_flags_vertical = Control.SIZE_EXPAND_FILL
	v.add_child(_chat)
	var h := HBoxContainer.new()
	v.add_child(h)
	_input = LineEdit.new()
	_input.placeholder_text = "Digite sua pergunta (ex.: \"Quando começou?\", \"Tem alergia a algum remédio?\") e pressione Enter"
	_input.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_input.text_submitted.connect(func(_t): _ask())
	h.add_child(_input)
	h.add_child(UITheme.button("Perguntar", _ask, 140))
	v.add_child(_tip("O paciente só conta o que for perguntado. Investigue início, evolução, sintomas associados, medicamentos, alergias e antecedentes. A voz (V) chega numa versão futura."))
	var sugg := HFlowContainer.new()
	sugg.visible = _student()
	v.add_child(sugg)
	var topics := MedicalData.topics()
	for id in topics:
		var t: Dictionary = topics[id]
		for q in t.get("sugestoes", []):
			var b := Button.new()
			b.text = t.get("rotulo", id)
			b.tooltip_text = q
			b.add_theme_font_size_override("font_size", 13)
			b.pressed.connect(func(): _input.text = q; _ask())
			sugg.add_child(b)
	return v


func _tab_exame() -> Control:
	var v := VBoxContainer.new()
	v.name = "Exame físico"
	v.add_child(_tip("Higienize as mãos na pia (F) antes de examinar. Sem o instrumento no inventário (TAB), a enfermagem afere por você."))
	var grid := GridContainer.new()
	grid.columns = 4
	v.add_child(grid)
	for id in MedicalData.EXAM_ACTIONS:
		var info: Array = MedicalData.EXAM_ACTIONS[id]
		var b := Button.new()
		b.text = info[0]
		b.custom_minimum_size = Vector2(205, 40)
		b.add_theme_font_size_override("font_size", 14)
		b.pressed.connect(_examine.bind(id))
		grid.add_child(b)
	_exam_log = _rich(220)
	_exam_log.size_flags_vertical = Control.SIZE_EXPAND_FILL
	v.add_child(_exam_log)
	return v


func _tab_exames() -> Control:
	var v := VBoxContainer.new()
	v.name = "Exames"
	v.add_child(_tip("Solicite apenas exames que mudam sua conduta. Exames sem indicação não somam pontos e aparecem como ponto de revisão."))
	var grid := GridContainer.new()
	grid.columns = 2
	v.add_child(grid)
	var ex := MedicalData.exams()
	for id in ex:
		var cb := CheckBox.new()
		cb.text = "%s (~%d min)" % [ex[id].nome, ex[id].tempo_min]
		cb.add_theme_color_override("font_color", INK)
		cb.add_theme_color_override("font_hover_color", INK)
		cb.add_theme_color_override("font_pressed_color", INK)
		grid.add_child(cb)
		_lab_checks[id] = cb
	v.add_child(UITheme.button("Solicitar exames marcados", _request_labs, 300))
	_lab_status = _rich(200)
	_lab_status.size_flags_vertical = Control.SIZE_EXPAND_FILL
	v.add_child(_lab_status)
	return v


func _tab_hipoteses() -> Control:
	var v := VBoxContainer.new()
	v.name = "Hipóteses"
	v.add_child(_dark("Selecione uma ou mais hipóteses diagnósticas (Ctrl+clique para várias):", 15))
	_hyp_list = ItemList.new()
	_hyp_list.select_mode = ItemList.SELECT_MULTI
	_hyp_list.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_hyp_list.add_theme_color_override("font_color", INK)
	_hyp_list.add_theme_color_override("font_selected_color", Color.WHITE)
	_hyp_list.add_theme_stylebox_override("panel", UITheme.panel_style(Color(0.93, 0.94, 0.95), 4))
	_style_list(_hyp_list)
	var hp := MedicalData.hypotheses()
	var ids := hp.keys()
	ids.sort_custom(func(a, b): return String(hp[a]) < String(hp[b]))
	for id in ids:
		_hyp_ids.append(id)
		_hyp_list.add_item(hp[id])
	_hyp_list.multi_selected.connect(func(_i, _s): _save_hypotheses())
	v.add_child(_hyp_list)
	v.add_child(_tip("A hipótese principal deve vir primeiro no seu raciocínio; diagnósticos diferenciais não são penalizados."))
	return v


func _tab_prescricao() -> Control:
	var v := VBoxContainer.new()
	v.name = "Prescrição"
	v.add_child(_tip("Confirme alergias antes de prescrever medicamentos. Posologias estão omitidas: o jogo avalia a escolha da conduta, não doses."))
	var h := HBoxContainer.new()
	h.size_flags_vertical = Control.SIZE_EXPAND_FILL
	v.add_child(h)
	_rx_list = ItemList.new()
	_rx_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_rx_list.add_theme_color_override("font_color", INK)
	_rx_list.add_theme_color_override("font_selected_color", Color.WHITE)
	_rx_list.add_theme_stylebox_override("panel", UITheme.panel_style(Color(0.93, 0.94, 0.95), 4))
	_style_list(_rx_list)
	var cat := MedicalData.catalog()
	for id in cat:
		_rx_ids.append(id)
		_rx_list.add_item("%s  ·  %s" % [cat[id].nome, cat[id].via])
	_rx_list.item_selected.connect(func(i):
		var it: Dictionary = cat[_rx_ids[i]]
		_rx_desc.text = "%s — classe: %s; via: %s. Posologia: omitida (conteúdo pendente de validação)." % [it.nome, it.classe, it.via])
	h.add_child(_rx_list)
	var right := VBoxContainer.new()
	right.custom_minimum_size.x = 360
	h.add_child(right)
	_rx_desc = _dark("Selecione um item.", 14)
	_rx_desc.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	right.add_child(_rx_desc)
	right.add_child(UITheme.button("Prescrever / solicitar à enfermagem", _prescribe, 340))
	right.add_child(_dark("Prescrito:", 15))
	_rx_done = _rich(200)
	_rx_done.size_flags_vertical = Control.SIZE_EXPAND_FILL
	right.add_child(_rx_done)
	return v


func _tab_desfecho() -> Control:
	var v := VBoxContainer.new()
	v.name = "Desfecho"
	v.add_child(_tip("Reavalie o paciente alguns minutos depois do tratamento antes de decidir. Alta exige melhora clínica e orientações."))
	var h := HBoxContainer.new()
	v.add_child(h)
	var group := ButtonGroup.new()
	for d in [["alta", "Alta com orientações"], ["observacao", "Observação (sala amarela)"], ["transferencia", "Solicitar transferência"]]:
		var b := CheckBox.new()
		b.text = d[1]
		b.button_group = group
		b.add_theme_color_override("font_color", INK)
		b.add_theme_color_override("font_pressed_color", INK)
		b.add_theme_color_override("font_hover_color", INK)
		b.toggled.connect(func(on): if on: _dest = d[0])
		h.add_child(b)
		_dest_buttons[d[0]] = b
	v.add_child(_dark("Evolução / anotações (vão para o prontuário):", 15))
	_notes = TextEdit.new()
	_notes.custom_minimum_size.y = 160
	_notes.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_notes.placeholder_text = "Ex.: Paciente reavaliado após conduta, refere melhora..."
	_notes.text_changed.connect(func(): if enc: enc.notes = _notes.text)
	v.add_child(_notes)
	_confirm = UITheme.button("Finalizar atendimento", _finalize, 300)
	v.add_child(_confirm)
	return v


# ------------------------------------------------------------------- ações
func open(p: PatientNPC) -> void:
	patient = p
	enc = p.encounter
	if enc.t_start < 0:
		enc.t_start = GameState.elapsed_minutes
		if not enc.changed.is_connected(_refresh):
			enc.changed.connect(_refresh)
		_chat.text = ""
		_exam_log.text = ""
		_notes.text = ""
		_dest = ""
		for b in _dest_buttons.values():
			b.button_pressed = false
		_hyp_list.deselect_all()
		for cb in _lab_checks.values():
			cb.button_pressed = false
		_append_chat("Paciente", enc.case_data.get("queixa_principal", ""))
		patient.say(enc.case_data.get("queixa_principal", ""))
	elif not enc.changed.is_connected(_refresh):
		enc.changed.connect(_refresh)
	var p_info: Dictionary = enc.case_data.paciente_ficticio
	_title.text = "Atendimento — %s · %d anos · %s" % [enc.patient_name, enc.age, "feminino" if enc.sex == "F" else "masculino"]
	_sub.text = "Senha %s · Classificação %s · Informante: %s · %s" % [enc.id, enc.risk.to_upper(), enc.informant_label(), p_info.get("ocupacao", "")]
	_confirm.disabled = enc.status == "finalizado"
	visible = true
	_tabs.current_tab = 0
	_refresh()
	_input.grab_focus.call_deferred()


func _process(_d: float) -> void:
	if visible:
		_clock.text = GameState.clock_text()


func _unhandled_input(event: InputEvent) -> void:
	if visible and event.is_action_pressed("menu"):
		closed.emit()
		get_viewport().set_input_as_handled()


func _append_chat(who: String, text: String) -> void:
	var col := "#0b4a5a" if who == "Você" else "#5a2a0b"
	_chat.append_text("[b][color=%s]%s:[/color][/b] %s\n" % [col, who, text])


func _ask() -> void:
	var q := _input.text.strip_edges()
	if q == "" or _busy or enc == null:
		return
	_input.text = ""
	_busy = true
	_append_chat("Você", q)
	var res := {"topico": DialogueResolver.match_topic(q).topico, "fonte": "offline"}
	if classifier and classifier.is_enabled():
		res = await classifier.classify(q)
	var ans := enc.ask(q, res.topico, GameState.elapsed_minutes, res.fonte)
	var raw := ans
	var who := "Paciente"
	if ans.begins_with("("):
		who = ans.substr(1, ans.find(")") - 1)
		who = "Paciente (%s)" % who.split(",")[1].strip_edges() if who.begins_with("paciente,") else who.capitalize()
		ans = ans.substr(ans.find(")") + 1).strip_edges()
	_append_chat(who, ans)
	patient.say(raw)
	_busy = false
	_input.grab_focus()


func _examine(action: String) -> void:
	if enc == null:
		return
	var by := "médico(a)"
	var need: String = MedicalData.EXAM_ACTIONS[action][1]
	if action == "sinais_vitais_enfermagem" or (need != "" and not GameState.has_item(need)):
		by = "enfermagem"
	var txt := enc.examine(action, GameState.elapsed_minutes, by)
	var label: String = MedicalData.EXAM_ACTIONS[action][0]
	var note := ""
	if by == "enfermagem" and action != "sinais_vitais_enfermagem":
		note = " [i](aferido pela enfermagem — você não tem: %s)[/i]" % need
	_exam_log.append_text("[b]%s · %s[/b]: %s%s\n" % [GameState.clock_text(), label, txt, note])


func _request_labs() -> void:
	var any := false
	for id in _lab_checks:
		var cb: CheckBox = _lab_checks[id]
		if cb.button_pressed and not enc.labs.has(id):
			enc.request_lab(id, GameState.elapsed_minutes)
			any = true
		cb.button_pressed = false
	if any:
		GameState.notify.emit("Exames solicitados. Resultados no e-PEP e nesta tela quando prontos.", "info")


func _save_hypotheses() -> void:
	var sel: Array[String] = []
	for i in _hyp_list.get_selected_items():
		sel.append(_hyp_ids[i])
	enc.set_hypotheses(sel)


func _prescribe() -> void:
	var sel := _rx_list.get_selected_items()
	if sel.is_empty() or enc == null:
		return
	var id := _rx_ids[sel[0]]
	var msg := enc.prescribe(id, GameState.elapsed_minutes)
	GameState.notify.emit("Enfermagem: %s" % msg, "ok")


func _finalize() -> void:
	if _dest == "":
		GameState.notify.emit("Escolha o desfecho: alta, observação ou transferência.", "aviso")
		return
	if enc.hypotheses.is_empty():
		GameState.notify.emit("Registre ao menos uma hipótese diagnóstica antes de finalizar.", "aviso")
		_tabs.current_tab = 3
		return
	var dir := get_tree().get_first_node_in_group("patient_director") as PatientDirector
	var res := dir.finish(patient, _dest)
	visible = false
	finalized.emit(res)


func _refresh() -> void:
	if enc == null or not visible:
		return
	var vt := ""
	for v in enc.vitals_log.slice(-4):
		var s: Dictionary = v.valores
		vt += "[b]%s[/b] %s\nPA %d×%d · FC %d · FR %d · SpO₂ %d%% · Tax %.1f\n" % [Encounter._hhmm(v.t), v.origem,
			s.pas, s.pad, s.fc, s.fr, s.spo2, s.temp]
	_vitals.text = vt if vt != "" else "Sem registros."
	var info := "[b]Perguntas feitas:[/b] %d\n[b]Exames físicos:[/b] %d\n" % [enc.questions.size(), enc.exam_log.size()]
	info += "[b]Hipóteses:[/b] %s\n" % (", ".join(enc.hypotheses.map(func(h): return MedicalData.hypotheses().get(h, h))) if not enc.hypotheses.is_empty() else "—")
	info += "[b]Prescrições:[/b]\n"
	for p in enc.prescriptions:
		info += "  • %s (%s)\n" % [p.nome, Encounter._hhmm(p.t)]
	info += "[b]Exames:[/b]\n"
	var ls := ""
	for k in enc.labs:
		var l: Dictionary = enc.labs[k]
		var name: String = MedicalData.exams().get(k, {}).get("nome", k)
		var line := "  • %s: %s\n" % [name, l.resultado if l.pronto else "aguardando (previsto %s)" % Encounter._hhmm(l.t_ready)]
		info += line
		ls += "• [b]%s[/b]: %s\n" % [name, l.resultado if l.pronto else "aguardando (previsto %s)" % Encounter._hhmm(l.t_ready)]
	_side_info.text = info
	_lab_status.text = ls if ls != "" else "Nenhum exame solicitado."
	var rx := ""
	for p in enc.prescriptions:
		rx += "• %s — %s\n" % [Encounter._hhmm(p.t), p.nome]
	_rx_done.text = rx
