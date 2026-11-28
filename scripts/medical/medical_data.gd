class_name MedicalData
extends RefCounted
## Acesso centralizado (com cache) aos dados clínicos em data/: tópicos de
## anamnese, hipóteses, intervenções, exames e casos. Inclui a validação de
## esquema dos casos (usada pelos testes e pelo editor de casos).

const CASES_DIR := "res://data/clinical_cases"
const TOPICS := "res://data/clinical_cases/_topicos.json"
const HYPOTHESES := "res://data/clinical_cases/_hipoteses.json"
const EXAMS := "res://data/clinical_cases/_exames.json"
const CATALOG := "res://data/medications/catalogo.json"

## Ações de exame físico: id → [rótulo, item do inventário necessário ou ""]
const EXAM_ACTIONS := {
	"inspecao": ["Inspeção geral", ""],
	"pressao_arterial": ["Pressão arterial", "esfigmomanometro"],
	"pulso": ["Pulso e frequência cardíaca", ""],
	"frequencia_respiratoria": ["Frequência respiratória", ""],
	"saturacao": ["Saturação de O₂", "oximetro"],
	"temperatura": ["Temperatura", "termometro"],
	"glicemia_capilar": ["Glicemia capilar", "glicosimetro"],
	"ausculta_cardiaca": ["Ausculta cardíaca", "estetoscopio"],
	"ausculta_pulmonar": ["Ausculta pulmonar", "estetoscopio"],
	"palpacao_abdominal": ["Palpação abdominal", ""],
	"consciencia": ["Nível de consciência", ""],
	"pupilas": ["Pupilas", ""],
	"perfusao": ["Pulsos e perfusão", ""],
	"sinais_vitais_enfermagem": ["Pedir sinais vitais à enfermagem", ""],
}

## Quais ações de exame cada pedido de sinais vitais à enfermagem cobre.
const NURSE_VITALS_COVER := ["pressao_arterial", "pulso", "frequencia_respiratoria", "saturacao", "temperatura"]

## Tempo-alvo de espera por cor de classificação (min, referência do jogo).
const WAIT_TARGET := {"vermelho": 0, "laranja": 10, "amarelo": 60, "verde": 120, "azul": 240}
const PRIORITY := {"vermelho": 0, "laranja": 1, "amarelo": 2, "verde": 3, "azul": 4}
const RISK_COLORS := {"vermelho": Color(0.86, 0.15, 0.15), "laranja": Color(0.95, 0.5, 0.1),
	"amarelo": Color(0.98, 0.8, 0.15), "verde": Color(0.2, 0.7, 0.35), "azul": Color(0.2, 0.45, 0.9)}

static var _cache: Dictionary = {}


static func clear_cache() -> void:
	_cache.clear()


static func _json(path: String) -> Dictionary:
	if _cache.has(path):
		return _cache[path]
	var d = JSON.parse_string(FileAccess.get_file_as_string(path)) if FileAccess.file_exists(path) else null
	var out: Dictionary = d if d is Dictionary else {}
	_cache[path] = out
	return out


static func topics() -> Dictionary:
	return _json(TOPICS).get("topicos", {})


static func hypotheses() -> Dictionary:
	return _json(HYPOTHESES).get("hipoteses", {})


static func exams() -> Dictionary:
	return _json(EXAMS).get("exames", {})


static func catalog() -> Dictionary:
	return _json(CATALOG).get("itens", {})


## Lista os caminhos de todos os casos (ignora arquivos iniciados por "_").
static func case_paths() -> PackedStringArray:
	var out := PackedStringArray()
	_scan(CASES_DIR, out)
	out.sort()
	return out


static func _scan(dir: String, out: PackedStringArray) -> void:
	var d := DirAccess.open(dir)
	if d == null:
		return
	for f in d.get_files():
		if f.ends_with(".json") and not f.begins_with("_"):
			out.append(dir.path_join(f))
	for sub in d.get_directories():
		_scan(dir.path_join(sub), out)


static func load_case(path: String) -> Dictionary:
	return _json(path)


static func all_cases() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for p in case_paths():
		var c := load_case(p)
		if not c.is_empty():
			out.append(c)
	return out


static func case_by_id(id: String) -> Dictionary:
	for c in all_cases():
		if c.get("id") == id:
			return c
	return {}


## Valida estrutura e coerência interna de um caso. Retorna a lista de erros.
static func validate_case(c: Dictionary) -> PackedStringArray:
	var err := PackedStringArray()
	for k in ["id", "versao", "titulo", "categoria", "gravidade", "classificacao_risco", "paciente_ficticio",
			"informante", "queixa_principal", "respostas", "sinais_vitais_iniciais", "intervencoes", "exame_fisico",
			"hipoteses_corretas", "avaliacao", "explicacao_educacional", "referencias", "validacao"]:
		if not c.has(k):
			err.append("campo obrigatório ausente: %s" % k)
	if not err.is_empty():
		return err
	if c.get("ficticio") != true:
		err.append("caso precisa ser marcado como fictício")
	if not PRIORITY.has(c["classificacao_risco"]):
		err.append("classificação de risco inválida: %s" % c["classificacao_risco"])
	var v: Dictionary = c["validacao"]
	if v.get("status") not in ["PENDENTE", "EM_REVISAO", "REVISADO", "OBSOLETO"]:
		err.append("status de validação inválido")
	if v.get("status") == "REVISADO" and (v.get("revisor") == null or v.get("registro") == null or v.get("data") == null):
		err.append("REVISADO exige revisor, registro e data")
	var tp := topics()
	for t in c["respostas"]:
		if not tp.has(t):
			err.append("tópico de resposta desconhecido: %s" % t)
	if not c["respostas"].has("queixa_principal"):
		err.append("resposta para queixa_principal é obrigatória")
	for k in ["fc", "pas", "pad", "fr", "spo2", "temp", "glicemia", "glasgow"]:
		if not c["sinais_vitais_iniciais"].has(k):
			err.append("sinal vital inicial ausente: %s" % k)
	var sv: Dictionary = c["sinais_vitais_iniciais"]
	if sv.has("spo2") and (sv["spo2"] < 50 or sv["spo2"] > 100):
		err.append("SpO2 fora de faixa física")
	if sv.has("glasgow") and (sv["glasgow"] < 3 or sv["glasgow"] > 15):
		err.append("Glasgow fora de 3–15")
	var cat := catalog()
	for i in c["intervencoes"]:
		if not cat.has(i):
			err.append("intervenção fora do catálogo: %s" % i)
		for e in c["intervencoes"][i].get("efeitos", []):
			if not sv.has(e.get("var", "")):
				err.append("efeito de %s em variável inexistente: %s" % [i, e.get("var")])
	for a in c["exame_fisico"]:
		if not EXAM_ACTIONS.has(a):
			err.append("ação de exame físico desconhecida: %s" % a)
	var hp := hypotheses()
	for h in c["hipoteses_corretas"] + c.get("hipoteses_aceitaveis", []):
		if not hp.has(h):
			err.append("hipótese fora da lista: %s" % h)
	var ex := exams()
	for e in c.get("exames", {}):
		if not ex.has(e):
			err.append("exame fora do catálogo: %s" % e)
	var av: Dictionary = c["avaliacao"]
	for t in av.get("anamnese_essencial", []):
		if not tp.has(t):
			err.append("tópico essencial desconhecido: %s" % t)
	for a in av.get("exame_essencial", []):
		if not EXAM_ACTIONS.has(a):
			err.append("exame essencial desconhecido: %s" % a)
	for group in ["condutas_essenciais", "condutas_aceitaveis"]:
		for item in av.get(group, []):
			for alt in String(item).split("|"):
				if not cat.has(alt):
					err.append("%s: item fora do catálogo: %s" % [group, alt])
	for group in ["condutas_risco", "condutas_desnecessarias"]:
		for item in av.get(group, {}):
			if not cat.has(item):
				err.append("%s: item fora do catálogo: %s" % [group, item])
	for d in av.get("desfechos_adequados", []) + av.get("desfechos_aceitaveis", []):
		if d not in ["alta", "observacao", "transferencia"]:
			err.append("desfecho inválido: %s" % d)
	if av.get("desfechos_adequados", []).is_empty():
		err.append("defina ao menos um desfecho adequado")
	if c["referencias"].is_empty():
		err.append("cite ao menos uma referência")
	return err
