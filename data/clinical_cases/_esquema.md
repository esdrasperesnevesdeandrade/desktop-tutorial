# Esquema de caso clínico

Referência viva: os 3 casos em `respiratorio/`, `metabolico/` e `gastrointestinal/` e o validador `MedicalData.validate_case()` (executado pelos testes). O exemplo abaixo resume os campos.

Um arquivo JSON por caso/variante de gravidade: `data/clinical_cases/<categoria>/<id>.json`. Todo caso nasce com `validacao.status = "PENDENTE"` (CLINICAL_VALIDATION.md).

```json
{
  "id": "asma_moderada_adulto_01",
  "versao": 1,
  "titulo": "Crise de asma — adulto",
  "categoria": "respiratorio",
  "gravidade": "moderada",
  "ficticio": true,
  "paciente_ficticio": {"nome": "(gerado)", "idade": 0, "sexo": "", "ocupacao": "", "municipio": ""},
  "chegada": {"modo": "caminhando|cadeira_de_rodas|maca", "acompanhante": false},
  "queixa_principal": "",
  "hda": "",
  "antecedentes_pessoais": [],
  "antecedentes_familiares": [],
  "alergias": [],
  "medicamentos": [],
  "habitos": [],
  "respostas": {"inicio_sintomas": "", "febre": "", "dor": "", "...": ""},
  "revela_espontaneamente": ["queixa_principal"],
  "sinais_vitais_iniciais": {"fc": 0, "pas": 0, "pad": 0, "fr": 0, "spo2": 0, "temp": 0.0, "glicemia": 0, "glasgow": 15, "dor": 0},
  "exame_fisico": {"geral": "", "ausculta_pulmonar": "", "ausculta_cardiaca": "", "abdome": "", "neurologico": "", "pupilas": "", "perfusao": ""},
  "exames": {"hemograma": {"resultado": {}, "tempo_min": 60}},
  "estados": {"inicial": {"regras": []}},
  "intervencoes": {"oxigenio": {"efeito": []}},
  "hipoteses_aceitas": [],
  "diagnostico_referencia": "",
  "criterios_avaliacao": {"essenciais": [], "aceitaveis": [], "risco": [], "desnecessarios": []},
  "referencias": [{"titulo": "", "ano": 0, "url": ""}],
  "validacao": {"status": "PENDENTE", "revisor": null, "registro": null, "data": null, "parecer": null}
}
```

Regras: nenhum dado de paciente real; respostas só pelos tópicos definidos; achados coerentes com sinais vitais e estado; critérios não recompensam exames/medicamentos desnecessários e aceitam condutas alternativas justificáveis.
