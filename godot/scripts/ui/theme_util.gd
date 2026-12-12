extends RefCounted
class_name ThemeUtil

static var _font: Font


static func handwritten() -> Font:
	if _font == null:
		if ResourceLoader.exists("res://assets/fonts/LXGWWenKai-Regular.ttf"):
			_font = load("res://assets/fonts/LXGWWenKai-Regular.ttf")
		else:
			_font = ThemeDB.fallback_font
	return _font


static func style_button(btn: Button, fill: Color = Color(0.95, 0.78, 0.55)) -> void:
	btn.add_theme_font_override("font", handwritten())
	btn.add_theme_font_size_override("font_size", 28)
	btn.custom_minimum_size = Vector2(240, 64)
	var normal := StyleBoxFlat.new()
	normal.bg_color = fill
	normal.corner_radius_top_left = 18
	normal.corner_radius_top_right = 18
	normal.corner_radius_bottom_left = 18
	normal.corner_radius_bottom_right = 18
	normal.content_margin_left = 18
	normal.content_margin_right = 18
	normal.content_margin_top = 10
	normal.content_margin_bottom = 10
	normal.border_width_left = 3
	normal.border_width_top = 3
	normal.border_width_right = 3
	normal.border_width_bottom = 3
	normal.border_color = Color(0.25, 0.18, 0.12)
	btn.add_theme_stylebox_override("normal", normal)
	var hover := normal.duplicate()
	hover.bg_color = fill.lightened(0.08)
	btn.add_theme_stylebox_override("hover", hover)
	var pressed := normal.duplicate()
	pressed.bg_color = fill.darkened(0.08)
	btn.add_theme_stylebox_override("pressed", pressed)


static func style_label(label: Label, size: int = 28, color: Color = Color(0.2, 0.14, 0.1)) -> void:
	label.add_theme_font_override("font", handwritten())
	label.add_theme_font_size_override("font_size", size)
	label.add_theme_color_override("font_color", color)
