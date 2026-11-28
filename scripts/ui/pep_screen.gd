extends Control
## e-PEP: prontuário eletrônico FICTÍCIO usado ao sentar no computador.
## Abas: Fila de atendimento (chamar paciente para este consultório),
## Prontuário (registro do paciente selecionado + evolução editável),
## Exames (resultados) e Documentos (modelos exportáveis).
## Todo documento traz a marca "SIMULAÇÃO — SEM VALIDADE CLÍNICA".

signal closed

const WATERMARK := "SIMULAÇÃO — SEM VALIDADE CLÍNICA"
const DOCS := ["Receituário", "Solicitação de exames", "Atestado", "Encaminhamento", "Alta médica",
	"Solicitação de transferência"]
const INK := Color(0.12, 0.16, 0.18)

var _station: Node3D
var _clock: Label
var _queue_box: VBoxContainer
var _queue_note: Label
var _record: RichTextLabel
var _notes: TextEdit
var _labs: RichTextLabel
var _doc_preview: RichTextLabel
var _selector: OptionButton
var _sel_enc: Array[Encounter] = []
var _doc_kind := "Receituário"
var _refresh_t := 0.0


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	theme = UITheme.get_theme()
	visible = false
	var bg := ColorRect.new()
	bg.color = Color(0, 0, 0, 0.55)
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(bg)
	var margin := MarginContainer.new()
	margin.set_anchors_preset(Control.PRESET_FULL_RECT)
	for s in ["left", "right", "top", "bottom"]:
		margin.add_theme_constant_override("margin_" + s, 50)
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
	tabs.tab_changed.connect(func(_i): _refresh_all())
	var foot := HBoxContainer.new()
	v.add_child(foot)
	var info := UITheme.label("Usuário: Médico(a) plantonista · CRM fictício: SIM-0000/PE · Não utilize dados reais de pacientes.", 13, Color(0.25, 0.3, 0.32))
	info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	foot.add_child(info)
	foot.add_child(UITheme.button("Levantar (ESC)", func(): closed.emit(), 200))


func _dark(text: String, size := 16) -> Label:
	return UITheme.label(text, size, INK)


func _rich() -> RichTextLabel:
	var r := RichTextLabel.new()
	r.bbcode_enabled = true
	r.size_flags_vertical = Control.SIZE_EXPAND_FILL
	r.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	r.add_theme_color_override("default_color", INK)
	r.add_theme_font_size_override("normal_font_size", 15)
	r.add_theme_font_size_override("bold_font_size", 15)
	r.add_theme_stylebox_override("normal", UITheme.panel_style(Color(1, 1, 1), 2))
	return r


func _director() -> PatientDirector:
	return get_tree().get_first_node_in_group("patient_director") as PatientDirector


func open(station: Node) -> void:
	_station = station
	visible = true
	_refresh_all()


func _process(d: float) -> void:
	if not visible:
		return
	_clock.text = "%s · %s" % [GameState.current_room_name, GameState.clock_text()]
	_refresh_t -= d
	if _refresh_t <= 0.0:
		_refresh_t = 1.0
		_refresh_queue()
		_refresh_labs()


func _unhandled_input(event: InputEvent) -> void:
	if visible and event.is_action_pressed("menu"):
		closed.emit()
		get_viewport().set_input_as_handled()


func _refresh_all() -> void:
	_refresh_queue()
	_refresh_selector()
	_refresh_record()
	_refresh_labs()
	_preview_doc(_doc_kind)


# ------------------------------------------------------------------- fila
func _tab_fila() -> Control:
	var v := VBoxContainer.new()
	v.name = "Fila de atendimento"
	var grid := GridContainer.new()
	grid.columns = 6
	grid.add_theme_constant_override("h_separation", 26)
	for h in ["Senha", "Paciente", "Classificação", "Queixa", "Espera", "Situação"]:
		grid.add_child(_dark(h, 16))
	v.add_child(grid)
	v.add_child(HSeparator.new())
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	v.add_child(scroll)
	_queue_box = VBoxContainer.new()
	_queue_box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(_queue_box)
	_queue_note = _dark("", 14)
	v.add_child(_queue_note)
	var leg := HBoxContainer.new()
	leg.add_theme_constant_override("separation", 18)
	for c in [["Vermelho — emergência", "vermelho"], ["Laranja — muito urgente", "laranja"], ["Amarelo — urgente", "amarelo"],
			["Verde — pouco urgente", "verde"], ["Azul — não urgente", "azul"]]:
		var l := UITheme.label("■ " + c[0], 14, MedicalData.RISK_COLORS[c[1]].darkened(0.15))
		leg.add_child(l)
	v.add_child(leg)
	v.add_child(_dark("Ordem da fila: prioridade clínica e, em seguida, hora de chegada. Protocolo de cores ilustrativo, pendente de definição com revisão profissional.", 13))
	return v


func _refresh_queue() -> void:
	if _queue_box == null:
		return
	for ch in _queue_box.get_children():
		ch.queue_free()
	var dir := _director()
	if dir == null:
		return
	var room := {}
	var b := get_tree().get_first_node_in_group("upa_builder") as UPABuilder
	if b and _station:
		room = b.room_at(_station.global_position)
	var is_consult: bool = room.get("tipo", "") == "consultorio"
	var busy: PatientNPC = dir.patient_in_room(room.get("id", "")) if is_consult else null
	_queue_note.text = ("Chamadas serão feitas para: %s." % room.get("nome", "")) if is_consult else "Este computador não está em um consultório: a chamada de pacientes fica desabilitada."
	if busy:
		_queue_note.text += " Paciente atual neste consultório: %s (%s)." % [busy.display_name, busy.encounter.id]
	var list := dir.medical_queue()
	for p in dir.all_active():
		if not p in list:
			list.append(p)
	if list.is_empty():
		_queue_box.add_child(_dark("Nenhum paciente na unidade no momento.", 17))
		return
	for p in list:
		var e := p.encounter
		var h := HBoxContainer.new()
		h.add_theme_constant_override("separation", 18)
		h.add_child(_cell(e.id, 70))
		h.add_child(_cell(e.patient_name, 230))
		var risk_txt := e.risk.to_upper() if e.t_triage >= 0 else "não classificado"
		var rl := UITheme.label(risk_txt, 15, MedicalData.RISK_COLORS.get(e.risk, INK).darkened(0.2) if e.t_triage >= 0 else Color(0.4, 0.4, 0.4))
		rl.custom_minimum_size.x = 140
		h.add_child(rl)
		h.add_child(_cell(e.case_data.get("queixa_resumo", ""), 330))
		h.add_child(_cell("%d min" % roundi(GameState.elapsed_minutes - e.t_arrival), 70))
		h.add_child(_cell(_status_text(p), 170))
		if p.state == "aguardando_medico":
			var btn := UITheme.button("Chamar", func():
				var msg := dir.call_patient(p, _station)
				GameState.notify.emit(msg if msg != "" else "Senha %s chamada no painel: %s." % [e.id, room.get("nome", "")], "aviso" if msg != "" else "ok")
				_refresh_queue(), 120)
			btn.disabled = not is_consult or busy != null
			h.add_child(btn)
		_queue_box.add_child(h)


func _cell(text: String, w: int) -> Label:
	var l := _dark(text, 15)
	l.custom_minimum_size.x = w
	l.clip_text = true
	return l


func _status_text(p: PatientNPC) -> String:
	return {"fila_recepcao": "na recepção", "cadastro": "cadastro", "aguardando_classificacao": "aguarda classificação",
		"indo_classificacao": "em classificação", "classificacao": "em classificação", "aguardando_medico": "aguarda médico",
		"chamado": "chamado", "em_consultorio": "em atendimento", "indo_observacao": "indo à observação",
		"observacao": "em observação"}.get(p.state, p.state)


# ------------------------------------------------------------- prontuário
func _tab_prontuario() -> Control:
	var v := VBoxContainer.new()
	v.name = "Prontuário"
	var h := HBoxContainer.new()
	v.add_child(h)
	h.add_child(_dark("Paciente:", 16))
	_selector = OptionButton.new()
	_selector.custom_minimum_size.x = 520
	_selector.item_selected.connect(func(_i): _refresh_record(); _refresh_labs(); _preview_doc(_doc_kind))
	h.add_child(_selector)
	var split := HBoxContainer.new()
	split.size_flags_vertical = Control.SIZE_EXPAND_FILL
	v.add_child(split)
	_record = _rich()
	split.add_child(_record)
	var right := VBoxContainer.new()
	right.custom_minimum_size.x = 420
	split.add_child(right)
	right.add_child(_dark("Evolução médica (texto livre):", 15))
	_notes = TextEdit.new()
	_notes.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_notes.placeholder_text = "Registre a evolução, reavaliações e plano."
	_notes.text_changed.connect(func():
		var e := _selected()
		if e:
			e.notes = _notes.text)
	right.add_child(_notes)
	return v


func _refresh_selector() -> void:
	if _selector == null:
		return
	var prev := _selected()
	_selector.clear()
	_sel_enc.clear()
	var dir := _director()
	if dir == null:
		return
	for p in dir.patients:
		if is_instance_valid(p):
			_sel_enc.append(p.encounter)
	for e in _sel_enc:
		_selector.add_item("%s — %s (%s)" % [e.id, e.patient_name, e.status.replace("_", " ")])
	if _sel_enc.is_empty():
		_selector.add_item("Nenhum paciente")
	var idx := _sel_enc.find(prev)
	if idx < 0:
		for i in _sel_enc.size():
			if _sel_enc[i].status in ["em_atendimento", "chamado"]:
				idx = i
	_selector.select(maxi(idx, 0))


func _selected() -> Encounter:
	if _selector == null or _sel_enc.is_empty():
		return null
	var i := _selector.selected
	return _sel_enc[i] if i >= 0 and i < _sel_enc.size() else null


func _refresh_record() -> void:
	var e := _selected()
	if _record == null:
		return
	if e == null:
		_record.text = "Selecione um paciente."
		_notes.text = ""
		return
	_record.text = "[b]%s[/b]\n\n%s" % [WATERMARK, e.record_text()]
	if _notes.text != e.notes:
		_notes.text = e.notes


# ------------------------------------------------------------------ exames
func _tab_exames() -> Control:
	var v := VBoxContainer.new()
	v.name = "Exames"
	v.add_child(_dark("Resultados do paciente selecionado na aba Prontuário (tempos simulados):", 15))
	_labs = _rich()
	v.add_child(_labs)
	return v


func _refresh_labs() -> void:
	var e := _selected()
	if _labs == null:
		return
	if e == null or e.labs.is_empty():
		_labs.text = "Nenhum exame solicitado."
		return
	var t := ""
	for k in e.labs:
		var l: Dictionary = e.labs[k]
		var name: String = MedicalData.exams().get(k, {}).get("nome", k)
		if l.pronto:
			t += "[b]%s[/b] (liberado %s)\n%s\n\n" % [name, Encounter._hhmm(l.t_ready), l.resultado]
		else:
			t += "[b]%s[/b] — em processamento, previsto para %s\n\n" % [name, Encounter._hhmm(l.t_ready)]
	_labs.text = t


# -------------------------------------------------------------- documentos
func _tab_documentos() -> Control:
	var h := HBoxContainer.new()
	h.name = "Documentos"
	var left := VBoxContainer.new()
	h.add_child(left)
	for d in DOCS:
		left.add_child(UITheme.button(d, _preview_doc.bind(d), 260))
	left.add_child(HSeparator.new())
	left.add_child(UITheme.button("Exportar documento (.txt)", _export_doc, 260))
	_doc_preview = _rich()
	h.add_child(_doc_preview)
	return h


func doc_text(kind: String, e: Encounter) -> String:
	var L := PackedStringArray()
	L.append("==== %s ====" % WATERMARK)
	L.append(kind.to_upper())
	L.append("UPA 24h (unidade fictícia) — Plantão PE")
	L.append("Data/hora (jogo): Dia %d, %s" % [GameState.shift_day, GameState.clock_text()])
	if e:
		L.append("Paciente (fictício): %s · %d anos · senha %s" % [e.patient_name, e.age, e.id])
		match kind:
			"Receituário", "Alta médica":
				L.append("\nCondutas registradas:")
				for p in e.prescriptions:
					L.append("- %s (posologia omitida — conteúdo pendente de validação)" % p.nome)
				if kind == "Alta médica":
					L.append("\nDiagnóstico (hipótese): %s" % ", ".join(e.hypotheses.map(func(h): return MedicalData.hypotheses().get(h, h))))
					L.append("Orientações: retorno imediato se piora ou sinais de alarme.")
			"Solicitação de exames":
				L.append("\nExames solicitados:")
				for k in e.labs:
					L.append("- %s" % MedicalData.exams().get(k, {}).get("nome", k))
			"Atestado":
				L.append("\nAtesto, para fins de SIMULAÇÃO, que o paciente acima foi atendido nesta unidade fictícia.")
			"Encaminhamento", "Solicitação de transferência":
				L.append("\nMotivo: %s" % ", ".join(e.hypotheses.map(func(h): return MedicalData.hypotheses().get(h, h))))
				L.append("Resumo: %s" % e.case_data.get("queixa_resumo", ""))
	else:
		L.append("Paciente: ____________________ (fictício)")
	L.append("\n______________________________")
	L.append("Médico(a) plantonista — CRM fictício SIM-0000/PE (sem assinatura real)")
	L.append("==== %s ====" % WATERMARK)
	return "\n".join(L)


func _preview_doc(kind: String) -> void:
	_doc_kind = kind
	if _doc_preview == null:
		return
	_doc_preview.text = "[color=#c62828][b]%s[/b][/color]\n\n" % WATERMARK + doc_text(kind, _selected()).replace("==== %s ====" % WATERMARK, "")


func _export_doc() -> void:
	var e := _selected()
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path("user://documentos"))
	var path := "user://documentos/%s_%s_%d.txt" % [e.id if e else "SEM_PACIENTE", _doc_kind.to_lower().replace(" ", "_"), Time.get_unix_time_from_system()]
	var f := FileAccess.open(path, FileAccess.WRITE)
	if f == null:
		GameState.notify.emit("Não foi possível exportar o documento.", "aviso")
		return
	f.store_string(doc_text(_doc_kind, e))
	f.close()
	GameState.notify.emit("Documento exportado: %s" % ProjectSettings.globalize_path(path), "ok")
