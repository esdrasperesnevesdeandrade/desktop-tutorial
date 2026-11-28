class_name SettingsPanel
extends PanelContainer
## Painel de configurações reutilizado no menu principal e na pausa.

signal closed


func _ready() -> void:
	theme = UITheme.get_theme()
	custom_minimum_size = Vector2(560, 0)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 12)
	add_child(v)
	v.add_child(UITheme.label("Configurações", 28))

	var q := OptionButton.new()
	for i in Settings.PRESETS.size():
		q.add_item(Settings.PRESETS[i], i)
	q.select(Settings.graphics_preset)
	q.item_selected.connect(func(i): Settings.set_preset(i))
	v.add_child(_row("Qualidade gráfica", q))

	var fs := CheckBox.new()
	fs.button_pressed = Settings.fullscreen
	fs.toggled.connect(func(b): Settings.fullscreen = b; Settings.apply_global(); Settings.save_settings())
	v.add_child(_row("Tela cheia", fs))

	var sens := HSlider.new()
	sens.min_value = 0.0005
	sens.max_value = 0.006
	sens.step = 0.0001
	sens.value = Settings.mouse_sensitivity
	sens.custom_minimum_size.x = 220
	sens.value_changed.connect(func(x): Settings.mouse_sensitivity = x; Settings.save_settings())
	v.add_child(_row("Sensibilidade do mouse", sens))

	var fov := HSlider.new()
	fov.min_value = 60
	fov.max_value = 100
	fov.step = 1
	fov.value = Settings.fov
	fov.custom_minimum_size.x = 220
	fov.value_changed.connect(func(x): Settings.fov = x; Settings.apply_global(); Settings.save_settings())
	v.add_child(_row("Campo de visão (FOV)", fov))

	var bob := CheckBox.new()
	bob.button_pressed = Settings.head_bob
	bob.toggled.connect(func(b): Settings.head_bob = b; Settings.save_settings())
	v.add_child(_row("Balanço da câmera ao andar", bob))

	var vol := HSlider.new()
	vol.min_value = 0.0
	vol.max_value = 1.0
	vol.step = 0.05
	vol.value = Settings.master_volume
	vol.custom_minimum_size.x = 220
	vol.value_changed.connect(func(x): Settings.master_volume = x; Settings.apply_global(); Settings.save_settings())
	v.add_child(_row("Volume geral", vol))

	var fps := CheckBox.new()
	fps.button_pressed = Settings.show_fps
	fps.toggled.connect(func(b): Settings.show_fps = b; Settings.save_settings(); Settings.changed.emit())
	v.add_child(_row("Mostrar FPS", fps))

	var hint := UITheme.label("Baixa: sem SSAO/brilho, resolução 75%. Média: SSAO. Alta: SSAO + SSIL + MSAA 2x.\nUltra: + iluminação global SDFGI, MSAA 4x e sombras nas luzes principais.", 14, UITheme.TEXTO_SUAVE)
	hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	v.add_child(hint)
	var b := UITheme.button("Voltar", func(): closed.emit(), 200)
	b.size_flags_horizontal = Control.SIZE_SHRINK_END
	v.add_child(b)


func _row(text: String, ctrl: Control) -> HBoxContainer:
	var h := HBoxContainer.new()
	var l := UITheme.label(text)
	l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	h.add_child(l)
	h.add_child(ctrl)
	return h
