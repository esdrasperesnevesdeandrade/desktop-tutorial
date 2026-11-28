class_name LLMTopicClassifier
extends Node
## Provedor OPCIONAL de IA para interpretar perguntas livres.
## A IA apenas ESCOLHE um tópico da lista; o texto da resposta continua vindo
## do caso clínico (a IA não inventa achados, diagnósticos nem fisiologia).
## Sem configuração, ou em caso de erro/tempo esgotado, usa o interpretador
## offline. Configuração em user://ia.cfg:
##   [ia]
##   provedor="ollama"            ; "offline" (padrão), "ollama" ou "openai_compat"
##   url="http://127.0.0.1:11434/api/chat"
##   modelo="llama3.2"
##   chave_ambiente="MINHA_CHAVE" ; nome da variável de ambiente com a chave (opcional)

const CFG := "user://ia.cfg"
const TIMEOUT := 6.0

var provider := "offline"
var url := ""
var model := ""
var key_env := ""


func _ready() -> void:
	var cfg := ConfigFile.new()
	if cfg.load(CFG) == OK:
		provider = cfg.get_value("ia", "provedor", "offline")
		url = cfg.get_value("ia", "url", "")
		model = cfg.get_value("ia", "modelo", "")
		key_env = cfg.get_value("ia", "chave_ambiente", "")


func is_enabled() -> bool:
	return provider != "offline" and url != ""


## Classifica a pergunta. Sempre retorna {"topico", "fonte"}.
func classify(question: String) -> Dictionary:
	var offline := DialogueResolver.match_topic(question)
	if not is_enabled():
		return {"topico": offline.topico, "fonte": "offline"}
	var topics := MedicalData.topics()
	var req := HTTPRequest.new()
	req.timeout = TIMEOUT
	add_child(req)
	var headers := PackedStringArray(["Content-Type: application/json"])
	if key_env != "" and OS.has_environment(key_env):
		headers.append("Authorization: Bearer " + OS.get_environment(key_env))
	var body := JSON.stringify(build_request(question, topics))
	var err := req.request(url, headers, HTTPClient.METHOD_POST, body)
	if err != OK:
		req.queue_free()
		return {"topico": offline.topico, "fonte": "offline (falha de rede)"}
	var res: Array = await req.request_completed
	req.queue_free()
	if res[0] != HTTPRequest.RESULT_SUCCESS or res[1] != 200:
		return {"topico": offline.topico, "fonte": "offline (IA indisponível)"}
	var t := parse_response((res[3] as PackedByteArray).get_string_from_utf8(), topics)
	if t == "":
		return {"topico": offline.topico, "fonte": "offline (resposta da IA inválida)"}
	return {"topico": t, "fonte": "ia:" + model}


func build_request(question: String, topics: Dictionary) -> Dictionary:
	var lines := PackedStringArray()
	for id in topics:
		lines.append("%s: %s" % [id, topics[id].get("rotulo", id)])
	var system := ("Você classifica perguntas de um médico durante a anamnese em UM tópico. Responda SOMENTE com o id do "
		+ "tópico, sem explicações. Se nenhum servir, responda: nenhum.\nTópicos:\n" + "\n".join(lines))
	return {"model": model, "stream": false, "temperature": 0,
		"messages": [{"role": "system", "content": system}, {"role": "user", "content": question}]}


## Extrai o id de tópico de respostas no formato Ollama ou OpenAI-compatível.
static func parse_response(raw: String, topics: Dictionary) -> String:
	var d = JSON.parse_string(raw)
	var content := ""
	if d is Dictionary:
		if d.has("message"):
			content = str(d["message"].get("content", ""))
		elif d.has("choices") and d["choices"].size() > 0:
			content = str(d["choices"][0].get("message", {}).get("content", ""))
	else:
		content = raw
	content = content.strip_edges().to_lower()
	for id in topics:
		if content == id:
			return id
	for id in topics:
		if content.contains(id):
			return id
	return ""
