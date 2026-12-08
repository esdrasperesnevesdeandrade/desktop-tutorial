-- CIRURGIAS (avisos de cirurgia) de UM atendimento no MV — usado no Termo de Consentimento Anestésico.
--
-- O sistema roda esta consulta quando o paciente é escolhido no termo, passando
-- o número do atendimento em :atendimento. Não grava nada no MV.
--
-- Colunas esperadas pelo sistema (mantenha os apelidos):
--   CD_AVISO          código do aviso de cirurgia
--   DT_CIRURGIA       data/hora da cirurgia: agenda do centro cirúrgico (AGE_CIR);
--                     se não houver, início da cirurgia ou data do aviso
--   DS_CIRURGIA       nome da cirurgia (só para escolher na tela; não sai no termo)
--   NM_PRESTADOR      médico ligado ao aviso
--   NR_CRM            CRM do médico
--   DS_ATIVIDADE      atividade do médico no aviso (CIRURGIAO, ANESTESISTA...)
--   DS_ANESTESIA      anestesia a realizar (ex.: PORTE ANESTESICO 03) — PRO_FAT.CD_POR_ANE
--   DS_TIPO_ANESTESIA tipo de anestesia do aviso (GERAL, RAQUI, SEDACAO...) — marca os quadrinhos
-- Vem uma linha por médico: o sistema separa cirurgião e anestesista.
--
-- Se uma coluna da lista de dados não existir no MV, o sistema a deixa em branco sozinho
-- e continua (aparece um aviso na tela). Erros em FROM/JOIN/WHERE precisam de ajuste aqui.
-- Testada no MV do HMP em 08/12/2026.
-- Não coloque ";" no final.
SELECT
  av.cd_aviso_cirurgia                         AS cd_aviso,
  COALESCE((SELECT MIN(ag.dt_inicio_age_cir) FROM dbamv.age_cir ag WHERE ag.cd_aviso_cirurgia = av.cd_aviso_cirurgia), av.dt_inicio_cirurgia, av.dt_aviso_cirurgia) AS dt_cirurgia,
  ci.ds_cirurgia                               AS ds_cirurgia,
  pr.nm_prestador                              AS nm_prestador,
  pr.ds_codigo_conselho                        AS nr_crm,
  (SELECT am.ds_ati_med FROM dbamv.ati_med am WHERE am.cd_ati_med = pa.cd_ati_med) AS ds_atividade,
  (SELECT 'PORTE ANESTESICO ' || LPAD(pf.cd_por_ane, 2, '0') FROM dbamv.pro_fat pf WHERE pf.cd_pro_fat = ci.cd_pro_fat) AS ds_anestesia,
  (SELECT ta.ds_tip_anest FROM dbamv.tip_anest ta WHERE ta.cd_tip_anest = av.cd_tip_anest) AS ds_tipo_anestesia
FROM dbamv.aviso_cirurgia av
JOIN dbamv.cirurgia_aviso ca        ON ca.cd_aviso_cirurgia = av.cd_aviso_cirurgia
JOIN dbamv.cirurgia ci              ON ci.cd_cirurgia       = ca.cd_cirurgia
LEFT JOIN dbamv.prestador_aviso pa  ON pa.cd_aviso_cirurgia = av.cd_aviso_cirurgia
LEFT JOIN dbamv.prestador pr        ON pr.cd_prestador      = pa.cd_prestador
WHERE av.cd_atendimento = :atendimento
ORDER BY 2 DESC
