-- ACOMPANHANTES ATUAIS cadastrados na PORTARIA do MV.
--
-- >>> ESTE ARQUIVO PRECISA SER AJUSTADO PELA TI / DBA DO HOSPITAL. <<<
-- Os nomes das tabelas e colunas da Portaria variam conforme a versão do MV.
-- Enquanto a linha "-- CONFIGURAR" existir neste arquivo, a sincronização de
-- acompanhantes fica DESLIGADA (só os pacientes são sincronizados).
--
-- A consulta deve devolver UMA linha por acompanhante PRESENTE (sem saída registrada)
-- de pacientes internados, com estes apelidos (aliases):
--   CD_ATENDIMENTO   -> atendimento do paciente (liga com pacientes.sql)
--   NM_ACOMPANHANTE  -> nome do acompanhante
--   NR_DOCUMENTO     -> CPF/RG
--   DS_PARENTESCO    -> grau de parentesco (pode ser NULL)
--   NR_TELEFONE      -> telefone (pode ser NULL)
--   DT_ENTRADA       -> data/hora da entrada do acompanhante
-- Se houver mais de um por atendimento, o sistema considera o de DT_ENTRADA mais recente.
-- Não coloque ";" no final.
--
-- Exemplo (TROQUE "tabela_acompanhante_portaria" e as colunas pelos nomes reais do seu MV):
-- CONFIGURAR
SELECT
  ac.cd_atendimento     AS cd_atendimento,
  ac.nm_acompanhante    AS nm_acompanhante,
  ac.nr_documento       AS nr_documento,
  ac.ds_parentesco      AS ds_parentesco,
  ac.nr_telefone        AS nr_telefone,
  ac.dt_entrada         AS dt_entrada
FROM tabela_acompanhante_portaria ac
JOIN atendime a ON a.cd_atendimento = ac.cd_atendimento
WHERE a.tp_atendimento = 'I'
  AND a.dt_alta IS NULL
  AND ac.dt_saida IS NULL
