class_name MeshBatch
extends RefCounted
## Acumula caixas alinhadas aos eixos e gera poucas ArrayMesh agrupadas por
## material e por bloco espacial (CHUNK m). Isso reduz chamadas de desenho e
## mantém o descarte por frustum/oclusão eficiente.
## UVs em metros no espaço do mundo (projeção por eixo dominante da face).

const CHUNK := 8.0

var _tools: Dictionary = {}   # "mat|cx|cz" -> SurfaceTool
var _mats: Dictionary = {}    # chave -> id do material
var box_count := 0


func add_box(center: Vector3, size: Vector3, mat_id: String, skip_faces: int = 0) -> void:
	## skip_faces: bits 1=+X 2=-X 4=+Y 8=-Y 16=+Z 32=-Z (faces escondidas)
	var key := "%s|%d|%d" % [mat_id, floori(center.x / CHUNK), floori(center.z / CHUNK)]
	var st: SurfaceTool = _tools.get(key)
	if st == null:
		st = SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		_tools[key] = st
		_mats[key] = mat_id
	var h := size * 0.5
	var faces := [
		[Vector3.RIGHT, 1], [Vector3.LEFT, 2], [Vector3.UP, 4],
		[Vector3.DOWN, 8], [Vector3.BACK, 16], [Vector3.FORWARD, 32],
	]
	for f in faces:
		if skip_faces & int(f[1]):
			continue
		_add_face(st, center, h, f[0])
	box_count += 1


func _add_face(st: SurfaceTool, c: Vector3, h: Vector3, n: Vector3) -> void:
	# Eixos tangentes da face
	var u: Vector3
	var v: Vector3
	if absf(n.x) > 0.5:
		u = Vector3(0, 0, -n.x)
		v = Vector3(0, 1, 0)
	elif absf(n.y) > 0.5:
		u = Vector3(1, 0, 0)
		v = Vector3(0, 0, -n.y)
	else:
		u = Vector3(n.z, 0, 0)
		v = Vector3(0, 1, 0)
	var fc := c + n * h
	var hu := (u * h).abs().length()
	var hv := (v * h).abs().length()
	var corners := [
		fc - u * hu - v * hv, fc + u * hu - v * hv,
		fc + u * hu + v * hv, fc - u * hu + v * hv,
	]
	var uvs: Array[Vector2] = []
	for p in corners:
		uvs.append(_uv(p, n))
	var tangent := Plane(u, 1.0)
	var order := [0, 2, 1, 0, 3, 2]
	for i in order:
		st.set_normal(n)
		st.set_tangent(tangent)
		st.set_uv(uvs[i])
		st.add_vertex(corners[i])


func _uv(p: Vector3, n: Vector3) -> Vector2:
	if absf(n.x) > 0.5:
		return Vector2(-p.z * signf(n.x), -p.y)
	if absf(n.y) > 0.5:
		return Vector2(p.x, p.z)
	return Vector2(p.x * signf(n.z), -p.y)


## Cria MeshInstance3D sob `parent`. Retorna quantas malhas foram geradas.
func commit(parent: Node3D, cast_shadows := true) -> int:
	var count := 0
	for key in _tools:
		var st: SurfaceTool = _tools[key]
		var mesh := st.commit()
		var mi := MeshInstance3D.new()
		mi.name = "Malha_" + String(key).replace("|", "_")
		mi.mesh = mesh
		mi.material_override = UPAMaterials.get_mat(_mats[key])
		if not cast_shadows or String(_mats[key]) in ["luminaria", "vidro", "forro"]:
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		parent.add_child(mi)
		count += 1
	_tools.clear()
	_mats.clear()
	return count
