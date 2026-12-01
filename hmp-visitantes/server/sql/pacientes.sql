-- Pacientes internados no MV (atendimentos de internação sem alta), com leito e unidade.
-- Colunas esperadas pelo sistema (mantenha os apelidos/aliases):
--   CD_ATENDIMENTO, CD_PACIENTE, NM_PACIENTE, DT_NASCIMENTO, CD_LEITO, DS_LEITO,
--   DS_UNID_INT, NM_CONVENIO, NM_PRESTADOR
-- Não coloque ";" no final.
SELECT
  a.cd_atendimento                AS cd_atendimento,
  p.cd_paciente                   AS cd_paciente,
  p.nm_paciente                   AS nm_paciente,
  p.dt_nascimento                 AS dt_nascimento,
  l.cd_leito                      AS cd_leito,
  l.ds_leito                      AS ds_leito,
  u.ds_unid_int                   AS ds_unid_int,
  c.nm_convenio                   AS nm_convenio,
  pr.nm_prestador                 AS nm_prestador
FROM atendime a
JOIN paciente p        ON p.cd_paciente   = a.cd_paciente
JOIN leito l           ON l.cd_leito      = a.cd_leito
LEFT JOIN unid_int u   ON u.cd_unid_int   = l.cd_unid_int
LEFT JOIN convenio c   ON c.cd_convenio   = a.cd_convenio
LEFT JOIN prestador pr ON pr.cd_prestador = a.cd_prestador
WHERE a.tp_atendimento = 'I'
  AND a.dt_alta IS NULL
ORDER BY u.ds_unid_int, l.ds_leito
