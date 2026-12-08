# Guarda-volumes da portaria

Sistema local para a portaria controlar o armário de cada paciente internado, com os
pertences do paciente e dos acompanhantes.

- **Troca de acompanhante:** se quem sai deixou pertences no armário, o armário fica laranja
  e aparece uma pendência até tudo ser entregue.
- **Alta:** o armário fica vermelho e a portaria vê a lista do que entregar. Cada entrega
  registra quem retirou, e dá para imprimir um comprovante com espaço para assinatura.
- **Liberar armário:** com tudo entregue, o armário vai para o histórico.

## Como rodar

Precisa do [Node.js](https://nodejs.org) 18 ou mais novo. Na primeira vez, o `iniciar.bat` instala sozinho o driver do Oracle (`npm install`).

- **Windows:** dê dois cliques em `iniciar.bat`. O navegador abre em http://localhost:3001.
- **Linux/Mac:** `./iniciar.sh` ou `npm start`.

Deixe a janela do servidor aberta enquanto usa o sistema.

Outra porta: `PORT=3002 node server.js` (no Windows: `set PORT=3002` e depois `node server.js`).

## Integração com o MV

O sistema lê do banco do MV (Oracle) **só com SELECT** — nunca grava nada no MV:

- **Novo paciente:** abre a lista de internados do MV; o porteiro escolhe o paciente e
  informa só o armário e o acompanhante.
- **Alta:** quando a alta é lançada no MV, o armário vira pendência na portaria sozinho
  (com aviso sonoro). O botão de alta manual continua como reserva.
- **Troca de leito:** o leito do paciente é atualizado pelo MV.

### Configurar

1. Peça ao TI um **usuário Oracle só de leitura** com acesso a `DBAMV.ATENDIME`,
   `DBAMV.PACIENTE`, `DBAMV.LEITO` e `DBAMV.UNID_INT`, e o endereço do banco.
2. Copie `mv.config.exemplo.json` para `mv.config.json` e preencha usuário, senha e
   conexão (formato `IP:1521/SERVICO`). Esse arquivo não vai para o Git.
3. Teste a conexão: `node server.js --testar-mv`.
4. Rode o sistema normalmente (`iniciar.bat`). Ele consulta o MV a cada 60 segundos.

As consultas usadas estão em `mv.js`. Cada hospital pode ter regras próprias
(por exemplo, tipos de atendimento diferentes de `'I'`); para trocar sem mexer no código,
coloque `"consultas": {"internados": "SELECT ...", "altas": "SELECT ..."}` no
`mv.config.json`, mantendo os mesmos nomes de colunas (`ATENDIMENTO`, `PRONTUARIO`, `NOME`,
`LEITO`, `UNIDADE`, `DT_INTERNACAO` / `ATENDIMENTO`, `DT_ALTA`, `HR_ALTA`).

Oracle 11g ou mais antigo: instale o Oracle Instant Client e informe a pasta em
`"clienteOracle"` no `mv.config.json`.

### Testar sem o MV (simulação)

```
set MV_SIMULACAO=1
node server.js
```

(Linux/Mac: `MV_SIMULACAO=1 node server.js`.) A lista vem de `mv.simulacao.json`. Para simular
uma alta, preencha `"DT_ALTA": "2026-12-08T10:00:00"` em um paciente e salve o arquivo.

## Onde ficam os dados

- `dados/pacientes.json` — todos os registros, gravados a cada alteração.
- `dados/backups/pacientes-AAAA-MM-DD.json` — uma cópia por dia, automática.
- O botão **Salvar backup** baixa um arquivo; **Restaurar** carrega um backup
  (antes de restaurar, o servidor guarda uma cópia do estado atual em `dados/backups`).

A pasta `dados/` tem informações de pacientes: ela não vai para o Git.

## Acesso de outros computadores

Por padrão o servidor só aceita conexões do próprio computador. Para abrir de outra máquina
da rede: `HOST=0.0.0.0 node server.js` e acesse `http://IP-DO-COMPUTADOR:3001`.
Não há senha, então use isso só em rede interna confiável.

Também funciona abrindo o `index.html` direto, sem servidor, mas aí os dados ficam
só naquele navegador — use o botão de backup com frequência.
