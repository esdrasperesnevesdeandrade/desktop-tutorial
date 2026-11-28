class_name UPABuilder
extends Node3D
## Constrói uma UPA completa a partir de um arquivo de planta JSON
## (data/upas/layouts/*.json). Cada unidade tem a sua planta; os componentes
## (paredes, portas, janelas, luminárias, placas, mobiliário) são modulares.
##
## Sistema de coordenadas da planta: X = leste, Z = sul, Y = altura (m).

signal built

const G := 0.5                 ## grade da planta (m)
const WALL_T := 0.15           ## espessura de parede
const DOOR_H := 2.1
const WINDOW_TOP := 2.2
const BAND_H := 1.1            ## altura do barrado
const LIB_PATH := "res://data/equipment/equipment_library.json"

const BEHAVIORS := {
	"examinar": "res://scripts/equipment/interactable.gd",
	"coletavel": "res://scripts/equipment/coletavel.gd",
	"monitor": "res://scripts/equipment/monitor_multiparametrico.gd",
	"desfibrilador": "res://scripts/equipment/desfibrilador.gd",
	"computador": "res://scripts/equipment/computador.gd",
	"carro_emergencia": "res://scripts/equipment/carro_emergencia.gd",
	"oxigenio": "res://scripts/equipment/oxigenio.gd",
	"pia": "res://scripts/equipment/pia.gd",
	"bebedouro": "res://scripts/equipment/bebedouro.gd",
	"negatoscopio": "res://scripts/equipment/negatoscopio.gd",
	"painel_senha": "res://scripts/equipment/painel_senha.gd",
}

@export_file("*.json") var layout_path := "res://data/upas/layouts/caruaru_estadual.json"
@export var build_on_ready := true
@export var bake_navigation := true

var layout: Dictionary = {}
var library: Dictionary = {}
var rooms: Dictionary = {}          ## id -> {nome, rect: Rect2, tipo, ...}
var doors: Dictionary = {}          ## id -> Door
var props: Array[Node3D] = []
var seats: Array[Dictionary] = []   ## {pos, yaw, altura, tipo, sala, ocupante}
var warnings: PackedStringArray = []
var wall_height := 3.0
var parapet := 4.2
var nav_region: NavigationRegion3D
var stats := {}

var _batch := MeshBatch.new()
var _collision: StaticBody3D
var _segments: Dictionary = {}      ## chave -> {rooms:[], side:{}, kind, ...}
var _scene_cache: Dictionary = {}
var _night_lights: Array[Light3D] = []


func _ready() -> void:
	if build_on_ready:
		build()


func build() -> void:
	var t0 := Time.get_ticks_msec()
	layout = _load_json(layout_path)
	library = _load_json(LIB_PATH).get("modelos", {})
	if layout.is_empty():
		push_error("Planta não encontrada: %s" % layout_path)
		return
	wall_height = float(layout.get("altura_parede", 3.0))
	parapet = float(layout.get("altura_platibanda", wall_height + 1.0))
	nav_region = NavigationRegion3D.new()
	nav_region.name = "Navegacao"
	add_child(nav_region)
	_collision = StaticBody3D.new()
	_collision.name = "Colisao"
	_collision.collision_layer = 1
	nav_region.add_child(_collision)
	var geo := Node3D.new()
	geo.name = "Geometria"
	nav_region.add_child(geo)

	for r in layout.get("salas", []):
		var a: Array = r["r"]
		rooms[r["id"]] = {
			"id": r["id"], "nome": r["nome"], "tipo": r.get("tipo", ""),
			"rect": Rect2(a[0], a[1], a[2] - a[0], a[3] - a[1]),
			"piso": r.get("piso", "porcelanato"), "parede": r.get("parede", "parede"),
			"placa": r.get("placa", true),
		}
	_build_floors_and_ceilings()
	_collect_wall_segments()
	_apply_openings()
	_build_walls()
	_build_doors()
	_build_lights()
	_build_signs()
	var furniture := Node3D.new()
	furniture.name = "Mobiliario"
	nav_region.add_child(furniture)
	for e in layout.get("objetos", []):
		_spawn_prop(e, furniture)
	_build_exterior(geo)
	stats["malhas"] = _batch.commit(geo)
	stats["caixas"] = _batch.box_count
	stats["salas"] = rooms.size()
	stats["portas"] = doors.size()
	stats["objetos"] = props.size()
	if bake_navigation:
		_bake_navigation()
	stats["tempo_ms"] = Time.get_ticks_msec() - t0
	for w in warnings:
		push_warning("[UPABuilder] " + w)
	built.emit()


# ------------------------------------------------------------------ utilidades
func _load_json(path: String) -> Dictionary:
	if not FileAccess.file_exists(path):
		return {}
	var d = JSON.parse_string(FileAccess.get_file_as_string(path))
	return d if d is Dictionary else {}


func _box(center: Vector3, size: Vector3, mat: String, collide := false, skip := 0) -> void:
	_batch.add_box(center, size, mat, skip)
	if collide:
		_add_collider(center, size)


func _add_collider(center: Vector3, size: Vector3) -> void:
	var cs := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = size
	cs.shape = bs
	cs.position = center
	_collision.add_child(cs)


func room_at(p: Vector3) -> Dictionary:
	for id in rooms:
		var r: Rect2 = rooms[id]["rect"]
		if r.has_point(Vector2(p.x, p.z)):
			return rooms[id]
	return {}


func room_center(id: String) -> Vector3:
	var r: Rect2 = rooms[id]["rect"]
	var c := r.get_center()
	return Vector3(c.x, 0, c.y)


# ------------------------------------------------------------- pisos e forros
func _build_floors_and_ceilings() -> void:
	var h := wall_height
	for id in rooms:
		var r: Rect2 = rooms[id]["rect"]
		var c := r.get_center()
		var sz := r.size + Vector2(WALL_T, WALL_T)
		_box(Vector3(c.x, -0.05, c.y), Vector3(sz.x, 0.1, sz.y), rooms[id]["piso"], true, 8)
		_box(Vector3(c.x, h - 0.01, c.y), Vector3(r.size.x, 0.02, r.size.y), "forro", false, 4)
		_box(Vector3(c.x, h + 0.13, c.y), Vector3(sz.x, 0.24, sz.y), "laje", true, 8)


# ------------------------------------------------------------------- paredes
## Cada aresta da planta é quebrada em segmentos de G metros. Um segmento com
## uma única sala adjacente é parede externa (fachada).
func _collect_wall_segments() -> void:
	for id in rooms:
		var r: Rect2 = rooms[id]["rect"]
		var x0 := int(round(r.position.x / G))
		var z0 := int(round(r.position.y / G))
		var x1 := int(round(r.end.x / G))
		var z1 := int(round(r.end.y / G))
		for i in range(x0, x1):
			_seg("h", z0, i, id, 1)    # sala ao sul (+Z) da linha
			_seg("h", z1, i, id, -1)   # sala ao norte (-Z) da linha
		for j in range(z0, z1):
			_seg("v", x0, j, id, 1)    # sala a leste (+X)
			_seg("v", x1, j, id, -1)


func _seg(o: String, line: int, i: int, room_id: String, side: int) -> void:
	var key := "%s|%d|%d" % [o, line, i]
	if not _segments.has(key):
		_segments[key] = {"o": o, "line": line, "i": i, "rooms": [], "side": {}, "kind": "parede"}
	var s: Dictionary = _segments[key]
	s["rooms"].append(room_id)
	s["side"][side] = room_id


func _apply_openings() -> void:
	for d in layout.get("portas", []):
		_cut(d, "abertura" if d.get("tipo") == "abertura" else "porta")
	for w in layout.get("janelas", []):
		_cut(w, "janela")


func _cut(d: Dictionary, kind: String) -> void:
	var p: Array = d["p"]
	var w := float(d.get("largura", 1.0))
	var o := "h" if d["eixo"] == "x" else "v"
	var line := int(round((p[1] if o == "h" else p[0]) / G))
	var along := float(p[0] if o == "h" else p[1])
	var i0 := int(round((along - w * 0.5) / G))
	var i1 := int(round((along + w * 0.5) / G))
	var found := 0
	for i in range(i0, i1):
		var key := "%s|%d|%d" % [o, line, i]
		if _segments.has(key):
			_segments[key]["kind"] = kind
			_segments[key]["sill"] = float(d.get("peitoril", 1.0))
			found += 1
	if found != i1 - i0:
		warnings.append("Abertura %s fora de parede existente (%s)" % [d.get("id", str(p)), kind])


func _side_mat(s: Dictionary, side: int) -> String:
	if s["side"].has(side):
		return rooms[s["side"][side]]["parede"]
	return "fachada"


func _build_walls() -> void:
	# Agrupa segmentos contíguos com as mesmas propriedades em trechos.
	var lines := {}
	for key in _segments:
		var s: Dictionary = _segments[key]
		var lk := "%s|%d" % [s["o"], s["line"]]
		if not lines.has(lk):
			lines[lk] = []
		lines[lk].append(s)
	var runs := 0
	for lk in lines:
		var segs: Array = lines[lk]
		segs.sort_custom(func(a, b): return a["i"] < b["i"])
		var start := 0
		for k in range(1, segs.size() + 1):
			var brk: bool = k == segs.size()
			if not brk:
				var a: Dictionary = segs[k - 1]
				var b: Dictionary = segs[k]
				brk = b["i"] != a["i"] + 1 or _sig(a) != _sig(b)
			if brk:
				_emit_run(segs.slice(start, k))
				runs += 1
				start = k
	stats["trechos_parede"] = runs


func _sig(s: Dictionary) -> String:
	return "%s|%s|%s|%d|%s" % [s["kind"], _side_mat(s, 1), _side_mat(s, -1), s["rooms"].size(), s.get("sill", 0)]


func _emit_run(segs: Array) -> void:
	var s: Dictionary = segs[0]
	var o: String = s["o"]
	var line_pos: float = s["line"] * G
	var a0: float = s["i"] * G
	var a1: float = (segs[-1]["i"] + 1) * G
	var exterior: bool = s["rooms"].size() == 1
	var kind: String = s["kind"]
	# Extensão nas pontas das paredes horizontais para fechar quinas
	var ext := WALL_T * 0.5 if o == "h" else 0.0
	var top := parapet if exterior else wall_height
	var pieces: Array = []   # [y0, y1]
	match kind:
		"parede":
			pieces = [[0.0, top]]
		"porta", "abertura":
			pieces = [[DOOR_H, top]]
		"janela":
			pieces = [[0.0, float(s.get("sill", 1.0))], [WINDOW_TOP, top]]
	for side: int in [1, -1]:
		var mat := _side_mat(s, side)
		var is_ext_side: bool = not s["side"].has(side)
		for pc in pieces:
			var y0: float = pc[0]
			var y1: float = pc[1]
			if not is_ext_side:
				y1 = minf(y1, wall_height)
			if y1 <= y0:
				continue
			var off: float = side * WALL_T * 0.25
			_wall_box(o, line_pos + off, a0 - ext, a1 + ext, y0, y1, WALL_T * 0.5, mat)
			if is_ext_side:
				_facade_details(o, line_pos + side * WALL_T * 0.5, a0 - ext, a1 + ext, y0, y1, side)
			elif mat == "parede" and y0 < BAND_H:
				_wall_box(o, line_pos + side * (WALL_T * 0.5 + 0.004), a0 - ext, a1 + ext, y0,
						minf(BAND_H, y1), 0.008, "barrado")
	# Colisão: trecho inteiro (portas/aberturas só no lintel)
	var col_y0 := DOOR_H if kind in ["porta", "abertura"] else 0.0
	_wall_box(o, line_pos, a0 - ext, a1 + ext, col_y0, top, WALL_T, "", true)
	if kind == "janela":
		var sill := float(s.get("sill", 1.0))
		_wall_box(o, line_pos, a0, a1, sill, WINDOW_TOP, 0.02, "vidro")
		_wall_box(o, line_pos, a0, a1, sill - 0.03, sill, WALL_T + 0.06, "aluminio")
		_wall_box(o, line_pos, a0, a1, WINDOW_TOP, WINDOW_TOP + 0.04, WALL_T + 0.02, "aluminio")
		var n := int(round((a1 - a0) / 1.0))
		for k in range(n + 1):
			var a := a0 + k * (a1 - a0) / maxf(n, 1)
			_wall_box(o, line_pos, a - 0.025, a + 0.025, sill, WINDOW_TOP, 0.05, "aluminio")


func _wall_box(o: String, line_pos: float, a0: float, a1: float, y0: float, y1: float, thick: float,
		mat: String, collide := false) -> void:
	var len := a1 - a0
	var mid := (a0 + a1) * 0.5
	var c: Vector3
	var sz: Vector3
	if o == "h":
		c = Vector3(mid, (y0 + y1) * 0.5, line_pos)
		sz = Vector3(len, y1 - y0, thick)
	else:
		c = Vector3(line_pos, (y0 + y1) * 0.5, mid)
		sz = Vector3(thick, y1 - y0, len)
	if mat != "":
		_batch.add_box(c, sz, mat)
	if collide:
		_add_collider(c, sz)


## Detalhes de fachada: rodapé de concreto e faixa colorida na platibanda.
func _facade_details(o: String, face: float, a0: float, a1: float, y0: float, y1: float, side: int) -> void:
	var off := face + side * 0.01
	if y0 < 0.01:
		_wall_box(o, off, a0, a1, 0.0, minf(0.45, y1), 0.02, "fachada_base")
	if y1 >= parapet - 0.01:
		_wall_box(o, off, a0, a1, parapet - 0.75, parapet - 0.35, 0.02, "fachada_faixa")
		_wall_box(o, face - side * WALL_T * 0.25, a0, a1, parapet, parapet + 0.06, WALL_T + 0.1, "concreto")


# --------------------------------------------------------------------- portas
func _build_doors() -> void:
	var root := Node3D.new()
	root.name = "Portas"
	add_child(root)
	for d in layout.get("portas", []):
		if d.get("tipo") == "abertura":
			continue
		var p: Array = d["p"]
		var door := Door.new()
		var pos := Vector3(p[0], 0, p[1])
		var axis_x: bool = d["eixo"] == "x"
		# Salas dos dois lados da porta
		var n := Vector3(0, 0, 1) if axis_x else Vector3(1, 0, 0)
		var ra := room_at(pos + n * 0.4)
		var rb := room_at(pos - n * 0.4)
		var lbl: String = d.get("rotulo", "")
		if lbl == "":
			lbl = _door_label(ra, rb)
		# Abre para dentro da sala que não é circulação/espera
		var swing := 1.0
		if ra.is_empty() or ra.get("tipo") in ["circulacao", "recepcao"]:
			swing = -1.0
		door.setup(d["id"], d.get("tipo", "simples"), float(d.get("largura", 1.0)), lbl, swing)
		door.position = pos
		if not axis_x:
			door.rotation.y = deg_to_rad(90)
			# após girar 90°, +Z local aponta para +X do mundo
		root.add_child(door)
		doors[d["id"]] = door


func _door_label(ra: Dictionary, rb: Dictionary) -> String:
	for r in [ra, rb]:
		if not r.is_empty() and r.get("placa", true) and r.get("tipo") not in ["circulacao", "recepcao"]:
			return r["nome"]
	for r in [ra, rb]:
		if not r.is_empty():
			return r["nome"]
	return "Área externa"


# ---------------------------------------------------------------------- placas
func _build_signs() -> void:
	var root := Node3D.new()
	root.name = "Placas"
	add_child(root)
	for d in layout.get("portas", []):
		if d.get("tipo") == "automatica":
			continue
		var p: Array = d["p"]
		var axis_x: bool = d["eixo"] == "x"
		var pos := Vector3(p[0], 0, p[1])
		var n := Vector3(0, 0, 1) if axis_x else Vector3(1, 0, 0)
		for side: float in [1.0, -1.0]:
			var here := room_at(pos + n * side * 0.4)       # sala onde está o leitor
			var there := room_at(pos - n * side * 0.4)      # sala para onde a porta leva
			var text: String = d.get("rotulo", "")
			if text != "":
				# Rótulo explícito: só do lado da circulação/espera/exterior.
				if not (here.is_empty() or here.get("tipo") in ["circulacao", "recepcao"]):
					continue
				if there.get("tipo", "") == "recepcao":
					continue
			else:
				if there.is_empty() or not there.get("placa", true):
					continue
				text = there["nome"]
			_make_sign(root, pos + n * side * (WALL_T * 0.5 + 0.012) + Vector3(0, DOOR_H + 0.28, 0),
					n * side, text.to_upper())


func _make_sign(parent: Node3D, pos: Vector3, facing: Vector3, text: String) -> void:
	## Placa de identificação: largura calculada pelo texto real; textos longos
	## quebram em duas linhas equilibradas.
	const FS := 48
	const PX := 0.0021
	var font := ThemeDB.fallback_font
	var tw := font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, FS).x * PX
	var lines := 1
	if tw > 1.7 and text.contains(" "):
		var words := text.split(" ")
		var best := text
		var best_w := INF
		for i in range(1, words.size()):
			var l1 := " ".join(words.slice(0, i))
			var l2 := " ".join(words.slice(i))
			var mw := maxf(font.get_string_size(l1, 0, -1, FS).x, font.get_string_size(l2, 0, -1, FS).x) * PX
			if mw < best_w:
				best_w = mw
				best = l1 + "\n" + l2
		text = best
		tw = best_w
		lines = 2
	var w := tw + 0.26
	var h := 0.2 if lines == 1 else 0.3
	var s := Node3D.new()
	s.position = pos + Vector3(0, (h - 0.2) * 0.5, 0)
	parent.add_child(s)
	s.look_at(s.position - facing, Vector3.UP)    # -Z do nó aponta para dentro da parede
	var plate := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = Vector3(w, h, 0.015)
	plate.mesh = bm
	plate.material_override = UPAMaterials.get_mat("placa")
	s.add_child(plate)
	var band := MeshInstance3D.new()
	var bm2 := BoxMesh.new()
	bm2.size = Vector3(0.07, h, 0.017)
	band.mesh = bm2
	band.position = Vector3(-w * 0.5 + 0.035, 0, 0)
	band.material_override = UPAMaterials.get_mat("placa_faixa")
	s.add_child(band)
	var l := Label3D.new()
	l.text = text
	l.font_size = FS
	l.pixel_size = PX
	l.modulate = Color(0.06, 0.2, 0.26)
	l.outline_size = 0
	l.line_spacing = -6
	l.visibility_range_end = 25.0
	plate.visibility_range_end = 40.0
	band.visibility_range_end = 40.0
	l.position = Vector3(0.035, 0, 0.0085)
	l.double_sided = false
	s.add_child(l)


# ------------------------------------------------------------------ iluminação
func _build_lights() -> void:
	var root := Node3D.new()
	root.name = "Iluminacao"
	add_child(root)
	for id in rooms:
		var r: Rect2 = rooms[id]["rect"]
		var nx := maxi(1, int(round(r.size.x / 3.2)))
		var nz := maxi(1, int(round(r.size.y / 3.2)))
		var sx := r.size.x / nx
		var sz := r.size.y / nz
		var best: OmniLight3D
		var best_d := INF
		var c := r.get_center()
		for i in nx:
			for j in nz:
				var x := r.position.x + sx * (i + 0.5)
				var z := r.position.y + sz * (j + 0.5)
				_box(Vector3(x, wall_height - 0.025, z), Vector3(0.62, 0.03, 0.62), "luminaria")
				var l := OmniLight3D.new()
				l.position = Vector3(x, wall_height - 0.35, z)
				l.light_color = Color(1.0, 0.98, 0.95)
				l.light_energy = 1.1
				l.light_indirect_energy = 0.6
				l.omni_range = maxf(sx, sz) * 1.25 + 1.4
				l.omni_attenuation = 0.9
				l.light_specular = 0.35
				l.distance_fade_enabled = true
				l.distance_fade_begin = 28.0
				l.distance_fade_length = 6.0
				l.add_to_group("room_light")
				root.add_child(l)
				var dd := Vector2(x, z).distance_to(c)
				if dd < best_d:
					best_d = dd
					best = l
		if best:
			best.set_meta("principal", true)
			best.light_energy = 1.2


# --------------------------------------------------------------------- objetos
func _load_model(path: String) -> PackedScene:
	if not _scene_cache.has(path):
		_scene_cache[path] = load(path) if ResourceLoader.exists(path) else null
	return _scene_cache[path]


func _spawn_prop(e: Dictionary, parent: Node3D) -> Node3D:
	var mid: String = e["m"]
	var lib: Dictionary = library.get(mid, {})
	if lib.is_empty():
		warnings.append("Modelo desconhecido na planta: %s" % mid)
		return null
	var scene := _load_model(lib["arquivo"])
	if scene == null:
		warnings.append("Arquivo de modelo ausente: %s" % lib["arquivo"])
		return null
	var model: Node3D = scene.instantiate()
	model.name = "Modelo"
	var interacao: String = lib.get("interacao", "nenhuma")
	var body: StaticBody3D
	if interacao != "nenhuma" and BEHAVIORS.has(interacao):
		body = load(BEHAVIORS[interacao]).new()
	else:
		body = StaticBody3D.new()
	body.name = "%s_%d" % [e.get("id", mid), props.size()]
	body.collision_layer = 1
	body.position = Vector3(e["p"][0], float(e.get("y", 0.0)), e["p"][1])
	body.rotation.y = deg_to_rad(float(e.get("r", 0.0)))
	body.add_child(model)
	var aabb := _model_aabb(model)
	_apply_visibility_range(model, aabb, parent.name == "Exterior")
	var colisao: String = lib.get("colisao", "caixa")
	if colisao != "nenhuma":
		var cs := CollisionShape3D.new()
		var bs := BoxShape3D.new()
		if colisao == "tronco":
			bs.size = Vector3(0.3, 2.4, 0.3)
			cs.position = Vector3(0, 1.2, 0)
		else:
			bs.size = aabb.size.max(Vector3(0.05, 0.05, 0.05))
			cs.position = aabb.get_center()
		cs.shape = bs
		body.add_child(cs)
	if body is Interactable:
		(body as Interactable).configure(mid, lib, e, model)
	parent.add_child(body)
	props.append(body)
	_register_seats(mid, body)
	return body


## Registra assentos e leitos usados pelos NPCs (sentar/deitar).
func _register_seats(mid: String, b: Node3D) -> void:
	var offsets: Array = []
	var tipo := ""
	var h := 0.46
	match mid:
		"longarina_3":
			offsets = [-0.53, 0.0, 0.53]
			tipo = "longarina"
		"cadeira_simples":
			offsets = [0.0]
			tipo = "cadeira"
			h = 0.47
		"cadeira_escritorio":
			offsets = [0.0]
			tipo = "escritorio"
			h = 0.48
		"cama_hospitalar":
			offsets = [0.0]
			tipo = "leito"
			h = 0.62
	for ox in offsets:
		var p: Vector3 = b.transform * Vector3(ox, 0, 0)
		var yaw := b.rotation.y + (PI * 0.5 if tipo == "leito" else 0.0)
		seats.append({"pos": Vector3(p.x, 0, p.z), "yaw": yaw, "altura": h, "tipo": tipo,
			"sala": room_at(p).get("id", ""), "ocupante": null, "id": "%s_%d" % [b.name, seats.size()]})


## Assento livre mais próximo de `near` numa sala, de um tipo.
func free_seat(room_id: String, tipo: String, near := Vector3.INF) -> Dictionary:
	var best: Dictionary = {}
	var best_d := INF
	for s in seats:
		if s["sala"] != room_id or s["tipo"] != tipo or s["ocupante"] != null or s.has("reservado"):
			continue
		var d := 0.0 if near == Vector3.INF else near.distance_to(s["pos"])
		if d < best_d:
			best_d = d
			best = s
	return best


## Faixa de visibilidade por tamanho (HLOD simples): itens pequenos somem a
## curta distância; mobiliário médio a média distância; veículos/árvores nunca.
func _apply_visibility_range(model: Node3D, aabb: AABB, exterior: bool) -> void:
	if exterior:
		return
	var dim := aabb.size[aabb.get_longest_axis_index()]
	var end := 0.0
	if dim < 0.6:
		end = 14.0
	elif dim < 1.5:
		end = 32.0
	else:
		end = 55.0
	for gi in model.find_children("*", "GeometryInstance3D", true, false):
		var g := gi as GeometryInstance3D
		g.visibility_range_end = end
		g.visibility_range_end_margin = 2.0
		g.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_DISABLED
		if dim < 0.6:
			g.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF


func _model_aabb(n: Node3D) -> AABB:
	var out := AABB()
	var first := true
	for mi in n.find_children("*", "MeshInstance3D", true, false):
		var m := mi as MeshInstance3D
		var t := Transform3D.IDENTITY
		var p: Node = m
		while p != n and p != null:
			t = (p as Node3D).transform * t
			p = p.get_parent()
		var a := t * m.get_aabb()
		out = a if first else out.merge(a)
		first = false
	return out


func find_prop(instance_id: String) -> Node3D:
	for p in props:
		if p is Interactable and (p as Interactable).instance_id == instance_id:
			return p
	return null


# -------------------------------------------------------------------- exterior
func _build_exterior(_geo: Node3D) -> void:
	var ex: Dictionary = layout.get("exterior", {})
	if ex.is_empty():
		return
	var g: Array = ex["chao"]
	var gsz := Vector3(g[2] - g[0], 0.1, g[3] - g[1])
	var gc := Vector3((g[0] + g[2]) * 0.5, -0.11, (g[1] + g[3]) * 0.5)
	_box(gc, gsz, "grama", false, 8)
	# Colisão do terreno nivelada com o piso interno (y = 0); o visual externo
	# fica alguns centímetros abaixo para não sobrepor os pisos das salas.
	_add_collider(Vector3(gc.x, -0.05, gc.z), gsz)
	for k in ["estacionamento", "patio_ambulancia"]:
		if ex.has(k):
			var a: Array = ex[k]
			_box(Vector3((a[0] + a[2]) * 0.5, -0.05, (a[1] + a[3]) * 0.5),
					Vector3(a[2] - a[0], 0.02, a[3] - a[1]), "asfalto", false, 8)
	# Calçada ao redor do prédio (contorno das salas + margem)
	var bb := Rect2()
	var first := true
	for id in rooms:
		bb = rooms[id]["rect"] if first else bb.merge(rooms[id]["rect"])
		first = false
	var m := float(ex.get("calcada", 2.0))
	var outer := bb.grow(m)
	_box(Vector3(outer.get_center().x, -0.03, outer.get_center().y), Vector3(outer.size.x, 0.02, outer.size.y),
			"concreto", false, 8)
	# Acesso de pedestres até a entrada e via até o pátio de ambulâncias
	_box(Vector3(10, -0.028, 30.5), Vector3(3.0, 0.02, 3.0), "concreto", false, 8)
	# Vagas
	if ex.has("vagas"):
		var v: Dictionary = ex["vagas"]
		var s: Array = v["inicio"]
		var q := int(v["quantidade"])
		var esp := float(v["espaco"])
		var comp := float(v["comprimento"])
		for i in q + 1:
			var x := float(s[0]) + i * esp
			_box(Vector3(x, -0.035, float(s[1]) + comp * 0.5), Vector3(0.1, 0.01, comp), "faixa_branca")
		_box(Vector3(float(s[0]) + q * esp * 0.5, -0.035, float(s[1])), Vector3(q * esp, 0.01, 0.1), "faixa_branca")
	# Faixa amarela "EMBARQUE/DESEMBARQUE — AMBULÂNCIA"
	_box(Vector3(43.5, -0.035, 7.0), Vector3(0.15, 0.01, 6.0), "faixa_amarela")
	_box(Vector3(47.5, -0.035, 7.0), Vector3(0.15, 0.01, 6.0), "faixa_amarela")
	# Marquises com pilares
	for mq in ex.get("marquises", []):
		var r: Array = mq["r"]
		var h := float(mq["altura"])
		_box(Vector3((r[0] + r[2]) * 0.5, h + 0.1, (r[1] + r[3]) * 0.5), Vector3(r[2] - r[0], 0.2, r[3] - r[1]),
				"fachada", true)
		_box(Vector3((r[0] + r[2]) * 0.5, h + 0.28, (r[1] + r[3]) * 0.5), Vector3(r[2] - r[0] + 0.1, 0.16, r[3] - r[1] + 0.1),
				"fachada_faixa")
		for pl in mq.get("pilares", []):
			_box(Vector3(pl[0], h * 0.5, pl[1]), Vector3(0.3, h, 0.3), "fachada", true)
		var lamp := OmniLight3D.new()
		lamp.position = Vector3((r[0] + r[2]) * 0.5, h - 0.3, (r[1] + r[3]) * 0.5)
		lamp.light_energy = 1.4
		lamp.omni_range = 7.0
		lamp.light_color = Color(1, 0.96, 0.9)
		add_child(lamp)
		_night_lights.append(lamp)
	# Postes de iluminação
	for p in ex.get("postes", []):
		_box(Vector3(p[0], 3.0, p[1]), Vector3(0.14, 6.0, 0.14), "metal_escuro", true)
		_box(Vector3(p[0], 6.0, p[1] + 0.4), Vector3(0.3, 0.12, 0.9), "metal_escuro")
		_box(Vector3(p[0], 5.93, p[1] + 0.55), Vector3(0.24, 0.02, 0.5), "luminaria")
		var sl := SpotLight3D.new()
		sl.position = Vector3(p[0], 5.85, p[1] + 0.55)
		sl.rotation_degrees = Vector3(-90, 0, 0)
		sl.spot_angle = 60
		sl.spot_range = 12
		sl.light_energy = 3.0
		sl.light_color = Color(1.0, 0.85, 0.65)
		add_child(sl)
		_night_lights.append(sl)
	# Letreiro de fachada (sem logotipos oficiais)
	if ex.has("letreiro"):
		var lt: Dictionary = ex["letreiro"]
		var lp: Array = lt["p"]
		var root := Node3D.new()
		# Sobre a borda frontal da marquise de entrada (visível do estacionamento)
		var front_z := float(lp[1]) + WALL_T * 0.5 + 0.06
		var base_y := parapet - 0.55
		for mq in ex.get("marquises", []):
			var mr: Array = mq["r"]
			if float(lp[0]) > float(mr[0]) and float(lp[0]) < float(mr[2]) and absf(float(mr[1]) - float(lp[1])) < 0.5:
				front_z = float(mr[3]) - 0.3
				base_y = float(mq["altura"]) + 0.36 + 0.5
		root.position = Vector3(lp[0], base_y, front_z)
		add_child(root)
		var plate := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = Vector3(5.6, 1.0, 0.08)
		plate.mesh = bm
		plate.material_override = UPAMaterials.get_mat("letreiro")
		root.add_child(plate)
		var l := Label3D.new()
		l.text = lt.get("texto", "UPA 24h")
		l.font_size = 160
		l.pixel_size = 0.004
		l.outline_size = 0
		l.position = Vector3(0, 0.12, 0.045)
		root.add_child(l)
		var l2 := Label3D.new()
		l2.text = lt.get("subtexto", "")
		l2.font_size = 48
		l2.pixel_size = 0.004
		l2.outline_size = 0
		l2.position = Vector3(0, -0.32, 0.045)
		root.add_child(l2)
		var glow := OmniLight3D.new()
		glow.position = Vector3(0, 0, 0.8)
		glow.omni_range = 3.0
		glow.light_energy = 0.8
		root.add_child(glow)
		_night_lights.append(glow)
	var outdoor := Node3D.new()
	outdoor.name = "Exterior"
	add_child(outdoor)
	for e in ex.get("objetos", []):
		var n := _spawn_prop(e, outdoor)
		if n and e.get("id", "") == "ambulancia_1":
			_label_ambulance(n)
	set_night(false)


func _label_ambulance(n: Node3D) -> void:
	for side in [-1.0, 1.0]:
		var l := Label3D.new()
		l.text = "AMBULÂNCIA"
		l.font_size = 72
		l.pixel_size = 0.004
		l.modulate = Color(0.75, 0.05, 0.05)
		l.outline_size = 0
		l.position = Vector3(-0.9, 1.45, side * 0.99)
		l.rotation_degrees = Vector3(0, 0 if side > 0 else 180, 0)
		l.double_sided = false
		n.add_child(l)


func set_night(night: bool) -> void:
	for l in _night_lights:
		l.visible = night


# ------------------------------------------------------------------ navegação
func _bake_navigation() -> void:
	var nm := NavigationMesh.new()
	nm.geometry_parsed_geometry_type = NavigationMesh.PARSED_GEOMETRY_STATIC_COLLIDERS
	nm.geometry_collision_mask = 1
	nm.agent_radius = 0.3
	nm.agent_height = 1.8
	nm.agent_max_climb = 0.2
	nm.cell_size = 0.1
	nm.cell_height = 0.1
	var bb := Rect2()
	var first := true
	for id in rooms:
		bb = rooms[id]["rect"] if first else bb.merge(rooms[id]["rect"])
		first = false
	bb = bb.grow(12.0)
	nm.filter_baking_aabb = AABB(Vector3(bb.position.x, -1, bb.position.y), Vector3(bb.size.x, 4, bb.size.y))
	NavigationServer3D.map_set_cell_size(get_world_3d().navigation_map, nm.cell_size)
	NavigationServer3D.map_set_cell_height(get_world_3d().navigation_map, nm.cell_height)
	nav_region.navigation_mesh = nm
	nav_region.bake_navigation_mesh(false)
	stats["nav_poligonos"] = nm.get_polygon_count()
