class_name UITheme
extends RefCounted
## Tema visual único do jogo (cores inspiradas em sinalização hospitalar:
## azul-petróleo, branco e as cores da classificação de risco).

const PETROLEO := Color(0.04, 0.23, 0.29)
const PETROLEO_CLARO := Color(0.09, 0.42, 0.5)
const FUNDO := Color(0.03, 0.08, 0.1, 0.92)
const TEXTO := Color(0.93, 0.96, 0.96)
const TEXTO_SUAVE := Color(0.7, 0.8, 0.82)
const VERMELHO := Color(0.86, 0.2, 0.2)
const AMARELO := Color(0.98, 0.78, 0.18)
const VERDE := Color(0.25, 0.75, 0.45)
const AZUL := Color(0.25, 0.55, 0.9)

static var _theme: Theme


static func clear_cache() -> void:
	_theme = null


static func get_theme() -> Theme:
	if _theme:
		return _theme
	var t := Theme.new()
	t.default_font_size = 18
	t.set_color("font_color", "Label", TEXTO)
	t.set_color("font_color", "Button", TEXTO)
	t.set_color("font_hover_color", "Button", Color.WHITE)
	t.set_color("font_disabled_color", "Button", Color(0.55, 0.6, 0.62))
	t.set_stylebox("normal", "Button", _box(Color(0.08, 0.3, 0.37), 6, 1, Color(0.2, 0.5, 0.58)))
	t.set_stylebox("hover", "Button", _box(Color(0.12, 0.42, 0.5), 6, 1, Color(0.5, 0.8, 0.85)))
	t.set_stylebox("pressed", "Button", _box(Color(0.05, 0.22, 0.27), 6, 1, Color(0.5, 0.8, 0.85)))
	t.set_stylebox("disabled", "Button", _box(Color(0.1, 0.15, 0.17), 6, 1, Color(0.2, 0.25, 0.27)))
	t.set_stylebox("focus", "Button", _box(Color(0, 0, 0, 0), 6, 2, Color(0.95, 0.85, 0.3)))
	t.set_stylebox("panel", "PanelContainer", _box(FUNDO, 10, 1, Color(0.2, 0.45, 0.5)))
	t.set_stylebox("panel", "Panel", _box(FUNDO, 10, 1, Color(0.2, 0.45, 0.5)))
	t.set_stylebox("normal", "LineEdit", _box(Color(0.95, 0.96, 0.96), 4, 1, Color(0.6, 0.65, 0.66)))
	t.set_stylebox("focus", "LineEdit", _box(Color(1, 1, 1), 4, 2, PETROLEO_CLARO))
	t.set_color("font_color", "LineEdit", Color(0.1, 0.12, 0.13))
	t.set_color("font_placeholder_color", "LineEdit", Color(0.45, 0.5, 0.52))
	t.set_stylebox("normal", "TextEdit", _box(Color(0.95, 0.96, 0.96), 4, 1, Color(0.6, 0.65, 0.66)))
	t.set_stylebox("focus", "TextEdit", _box(Color(1, 1, 1), 4, 2, PETROLEO_CLARO))
	t.set_color("font_color", "TextEdit", Color(0.1, 0.12, 0.13))
	t.set_color("default_color", "RichTextLabel", TEXTO)
	t.set_stylebox("tab_selected", "TabContainer", _box(PETROLEO_CLARO, 4, 0, Color.TRANSPARENT))
	t.set_stylebox("tab_unselected", "TabContainer", _box(Color(0.06, 0.15, 0.18), 4, 0, Color.TRANSPARENT))
	t.set_stylebox("tab_hovered", "TabContainer", _box(Color(0.1, 0.3, 0.35), 4, 0, Color.TRANSPARENT))
	t.set_stylebox("panel", "TabContainer", _box(Color(0.05, 0.1, 0.12, 0.96), 4, 1, Color(0.2, 0.4, 0.45)))
	t.set_color("font_color", "CheckBox", TEXTO)
	t.set_color("font_color", "OptionButton", TEXTO)
	_theme = t
	return t


static func _box(bg: Color, radius: int, border: int, border_col: Color) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.set_corner_radius_all(radius)
	s.set_border_width_all(border)
	s.border_color = border_col
	s.content_margin_left = 12
	s.content_margin_right = 12
	s.content_margin_top = 8
	s.content_margin_bottom = 8
	return s


static func panel_style(bg := FUNDO, radius := 10) -> StyleBoxFlat:
	return _box(bg, radius, 1, Color(0.2, 0.45, 0.5))


static func label(text: String, size := 18, color := TEXTO) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	return l


static func button(text: String, cb: Callable, min_w := 280) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(min_w, 46)
	b.pressed.connect(func(): Audio.play_ui("clique"))
	b.pressed.connect(cb)
	return b
