-- Acompanhantes presentes agora (sem saída registrada) de pacientes internados sem alta.
-- Usada pelo guarda-volumes como consulta padrão de acompanhantes (mv.js).
-- A view DBAMV.VDIC_MOVIMENTA_VISITA_ACOM é a movimentação de visitantes/acompanhantes do MV;
-- VISITANTE_ACOMPANHANTE = 'A' separa acompanhantes de visitas.
SELECT v.atendimento_do_paciente     AS atendimento,
       v.nome_visitante_acompanhante AS nome,
       v.numero_documento            AS documento,
       v.descricao_tipo_parentesco   AS parentesco,
       CASE WHEN v.hora_entrada IS NOT NULL
            THEN TRUNC(v.data_entrada) + (v.hora_entrada - TRUNC(v.hora_entrada))
            ELSE v.data_entrada END  AS dt_entrada
  FROM dbamv.vdic_movimenta_visita_acom v
  JOIN dbamv.atendime a ON a.cd_atendimento = v.atendimento_do_paciente
 WHERE a.tp_atendimento = 'I'
   AND a.dt_alta IS NULL
   AND v.data_saida IS NULL
   AND v.visitante_acompanhante = 'A'
