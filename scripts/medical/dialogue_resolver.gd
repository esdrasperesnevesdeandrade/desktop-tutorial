class_name DialogueResolver
extends RefCounted
## Interpretador OFFLINE de perguntas livres da anamnese.
## Converte o texto do jogador em um tópico do dicionário (_topicos.json) e
## devolve a resposta que o CASO define para esse tópico. Nunca cria
## informação: se o caso não tem resposta para o tópico, usa a frase de
## "não sei" do próprio caso.

const MIN_SCORE := 1

const _ACCENTS := {"á": "a", "à": "a", "â": "a", "ã": "a", "ä": "a", "é": "e", "ê": "e", "è": "e", "í": "i",
	"î": "i", "ó": "o", "ô": "o", "õ": "o", "ò": "o", "ú": "u", "ü": "u", "ù": "u", "ç": "c", "ñ": "n"}


static func normalize(text: String) -> String:
	var t := text.to_lower()
	var out := ""
	for ch in t:
		ch = _ACCENTS.get(ch, ch)
		var code := ch.unicode_at(0)
		var ok := (code >= 97 and code <= 122) or (code >= 48 and code <= 57)
		out += ch if ok else " "
	while out.contains("  "):
		out = out.replace("  ", " ")
	return out.strip_edges()


## Retorna {"topico": id, "pontos": n} (topico = "" se nada casar).
static func match_topic(text: String, topics: Dictionary = {}) -> Dictionary:
	if topics.is_empty():
		topics = MedicalData.topics()
	var norm := normalize(text)
	if norm == "":
		return {"topico": "", "pontos": 0}
	var padded := " " + norm + " "
	var words := norm.split(" ", false)
	var best := ""
	var best_score := 0
	for id in topics:
		var t: Dictionary = topics[id]
		var score := 0
		for w in words:
			if w in t.get("palavras", []):
				score += 1
		for f in t.get("frases", []):
			if padded.contains(" " + String(f) + " "):
				score += 2
		if score > best_score:
			best_score = score
			best = id
	if best_score < MIN_SCORE:
		return {"topico": "", "pontos": 0}
	return {"topico": best, "pontos": best_score}


## Resposta do caso para um tópico (ou a frase de desconhecimento do caso).
static func answer(case_data: Dictionary, topic: String) -> String:
	if topic == "":
		return "Desculpe, doutor(a), não entendi a pergunta."
	var r: Dictionary = case_data.get("respostas", {})
	if r.has(topic):
		return r[topic]
	return case_data.get("resposta_desconhecida", "Isso eu não sei dizer, doutor(a).")
