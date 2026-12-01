-- ACOMPANHANTES PRESENTES cadastrados na PORTARIA do MV (HMP).
--
-- Fonte: view DBAMV.VDIC_MOVIMENTA_VISITA_ACOM (movimentação de visitantes e
-- acompanhantes da Portaria; por baixo usa a tabela DBAMV.MVTO_VISITA_ACOM).
-- Considera somente:
--   - registros do tipo ACOMPANHANTE (visitantes ficam de fora)
--   - sem saída registrada (DATA_SAIDA vazia) = acompanhante presente
--   - de pacientes internados sem alta
--
-- Colunas esperadas pelo sistema (mantenha os apelidos):
--   CD_ATENDIMENTO, NM_ACOMPANHANTE, NR_DOCUMENTO, DS_TIPO_DOCUMENTO, DS_PARENTESCO, NR_TELEFONE, DT_ENTRADA
-- Se houver mais de um por atendimento, o sistema usa o de DT_ENTRADA mais recente.
-- Não coloque ";" no final.
SELECT
  v.atendimento_do_paciente                         AS cd_atendimento,
  v.nome_visitante_acompanhante                     AS nm_acompanhante,
  v.numero_documento                                AS nr_documento,
  v.descricao_documento                             AS ds_tipo_documento,   -- CPF, RG ou CNH
  v.descricao_tipo_parentesco                       AS ds_parentesco,
  v.telefone                                        AS nr_telefone,
  TO_DATE(TO_CHAR(v.data_entrada, 'YYYY-MM-DD') || ' ' ||
          TO_CHAR(NVL(v.hora_entrada, v.data_entrada), 'HH24:MI:SS'),
          'YYYY-MM-DD HH24:MI:SS')                  AS dt_entrada
FROM dbamv.vdic_movimenta_visita_acom v
JOIN dbamv.atendime a ON a.cd_atendimento = v.atendimento_do_paciente
WHERE v.visitante_acompanhante = 'A'          -- A = ACOMPANHANTE, V = VISITANTE
  AND v.data_saida IS NULL
  AND a.tp_atendimento = 'I'
  AND a.dt_alta IS NULL
