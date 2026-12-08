-- CIRURGIAS (avisos de cirurgia) de UM atendimento no MV — usado no Termo de Consentimento Anestésico.
--
-- O sistema roda esta consulta quando o paciente é escolhido no termo, passando
-- o número do atendimento em :atendimento. Não grava nada no MV.
--
-- Colunas esperadas pelo sistema (mantenha os apelidos):
--   CD_AVISO       código do aviso de cirurgia
--   DT_CIRURGIA    data/hora prevista da cirurgia
--   DS_CIRURGIA    nome da cirurgia (só para escolher na tela; não sai no termo)
--   NM_PRESTADOR   médico ligado ao aviso
--   NR_CRM         CRM do médico
--   DS_ATIVIDADE   atividade do médico no aviso (ex.: CIRURGIAO, ANESTESISTA)
--   DS_ANESTESIA   anestesia a realizar (ex.: PORTE ANESTESICO 03)
-- Pode vir mais de uma linha por aviso (um médico por linha): o sistema usa o CIRURGIÃO.
--
-- Se uma coluna da lista do SELECT não existir no MV, o sistema a deixa em branco sozinho
-- e continua (aparece um aviso na tela). Erros em FROM/JOIN/WHERE precisam de ajuste aqui.
-- Tabelas padrão do MV (Centro Cirúrgico). Se der erro ao buscar na tela, a TI confere
-- os nomes com "Sincronização > Descobrir tabelas de cirurgia" e ajusta aqui.
-- Não coloque ";" no final.
SELECT
  av.cd_aviso_cirurgia                         AS cd_aviso,
  av.dt_aviso_cirurgia                         AS dt_cirurgia,
  ci.ds_cirurgia                               AS ds_cirurgia,
  pr.nm_prestador                              AS nm_prestador,
  pr.ds_codigo_conselho                        AS nr_crm,
  (SELECT am.ds_ati_med FROM dbamv.ati_med am WHERE am.cd_ati_med = pa.cd_ati_med) AS ds_atividade,
  NULL                                         AS ds_anestesia   -- porte anestésico: coluna a confirmar no MV do HMP
FROM dbamv.aviso_cirurgia av
JOIN dbamv.cirurgia_aviso ca        ON ca.cd_aviso_cirurgia = av.cd_aviso_cirurgia
JOIN dbamv.cirurgia ci              ON ci.cd_cirurgia       = ca.cd_cirurgia
LEFT JOIN dbamv.prestador_aviso pa  ON pa.cd_aviso_cirurgia = av.cd_aviso_cirurgia
LEFT JOIN dbamv.prestador pr        ON pr.cd_prestador      = pa.cd_prestador
WHERE av.cd_atendimento = :atendimento
ORDER BY 2 DESC
