class_name UPAMaterials
extends RefCounted
## Biblioteca de materiais PBR reutilizáveis (um único StandardMaterial3D por
## id, compartilhado por todas as malhas → menos trocas de estado na GPU).
## As UVs das malhas da arquitetura estão em METROS no espaço do mundo;
## `uv1_scale` converte para o tamanho real de cada textura.

const TEX := "res://assets/textures/architecture/%s_%s.png"

## id: [textura, metros por repetição, rugosidade, metálico, cor (tinta)]
const DEFS := {
	"granilite": ["granilite", 2.0, 0.35, 0.0, Color(1, 1, 1)],
	"porcelanato": ["porcelanato", 1.2, 0.3, 0.0, Color(1, 1, 1)],
	"vinilico": ["vinilico", 2.0, 0.45, 0.0, Color(1, 1, 1)],
	"ceramica": ["ceramica", 1.2, 0.2, 0.0, Color(1, 1, 1)],
	"parede": ["parede", 2.0, 0.85, 0.0, Color(1, 1, 1)],
	"barrado": ["barrado", 2.0, 0.35, 0.0, Color(1, 1, 1)],
	"forro": ["forro", 1.25, 0.9, 0.0, Color(1, 1, 1)],
	"fachada": ["fachada", 2.0, 0.9, 0.0, Color(1, 1, 1)],
	"fachada_faixa": ["fachada", 2.0, 0.6, 0.0, Color(0.16, 0.45, 0.55)],
	"fachada_base": ["concreto", 1.5, 0.9, 0.0, Color(0.75, 0.75, 0.75)],
	"asfalto": ["asfalto", 4.0, 0.85, 0.0, Color(1, 1, 1)],
	"concreto": ["concreto", 1.5, 0.8, 0.0, Color(1, 1, 1)],
	"grama": ["grama", 3.0, 0.95, 0.0, Color(1, 1, 1)],
	"porta_mdf": ["porta_mdf", 1.0, 0.5, 0.0, Color(1, 1, 1)],
	"laje": ["concreto", 3.0, 0.9, 0.0, Color(0.85, 0.85, 0.85)],
}


static var _cache: Dictionary = {}


static func clear_cache() -> void:
	_cache.clear()


static func get_mat(id: String) -> Material:
	if _cache.has(id):
		return _cache[id]
	var m: Material
	if DEFS.has(id):
		var d: Array = DEFS[id]
		var sm := StandardMaterial3D.new()
		var alb := TEX % [d[0], "albedo"]
		var nor := TEX % [d[0], "normal"]
		if ResourceLoader.exists(alb):
			sm.albedo_texture = load(alb)
		if ResourceLoader.exists(nor):
			sm.normal_enabled = true
			sm.normal_texture = load(nor)
			sm.normal_scale = 0.6
		sm.albedo_color = d[4]
		sm.roughness = d[2]
		sm.metallic = d[3]
		var s := 1.0 / float(d[1])
		sm.uv1_scale = Vector3(s, s, s)
		sm.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
		m = sm
	else:
		m = _special(id)
	_cache[id] = m
	return m


static func _special(id: String) -> Material:
	var sm := StandardMaterial3D.new()
	match id:
		"vidro":
			sm.albedo_color = Color(0.7, 0.82, 0.86, 0.22)
			sm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
			sm.roughness = 0.05
			sm.metallic = 0.2
			sm.cull_mode = BaseMaterial3D.CULL_DISABLED
		"aluminio":
			sm.albedo_color = Color(0.78, 0.8, 0.82)
			sm.metallic = 0.8
			sm.roughness = 0.35
		"luminaria":
			sm.albedo_color = Color(1, 1, 1)
			sm.emission_enabled = true
			sm.emission = Color(1.0, 0.99, 0.96)
			sm.emission_energy_multiplier = 2.2
		"luminaria_apagada":
			sm.albedo_color = Color(0.85, 0.85, 0.85)
		"faixa_branca":
			sm.albedo_color = Color(0.92, 0.92, 0.9)
			sm.roughness = 0.7
		"faixa_amarela":
			sm.albedo_color = Color(0.95, 0.78, 0.1)
			sm.roughness = 0.7
		"placa":
			sm.albedo_color = Color(0.97, 0.97, 0.96)
			sm.roughness = 0.4
		"placa_faixa":
			sm.albedo_color = Color(0.1, 0.42, 0.5)
		"letreiro":
			sm.albedo_color = Color(0.06, 0.3, 0.55)
			sm.roughness = 0.3
		"vermelho":
			sm.albedo_color = Color(0.75, 0.08, 0.08)
		"metal_escuro":
			sm.albedo_color = Color(0.25, 0.26, 0.28)
			sm.metallic = 0.7
			sm.roughness = 0.4
		"chapa_inox":
			sm.albedo_color = Color(0.8, 0.8, 0.82)
			sm.metallic = 1.0
			sm.roughness = 0.3
		_:
			sm.albedo_color = Color(1, 0, 1)
			push_warning("Material desconhecido: %s" % id)
	return sm
