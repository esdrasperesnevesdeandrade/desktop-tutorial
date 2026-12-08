# Guarda-volumes da portaria

Sistema local para a portaria controlar o armário de cada paciente internado, com os
pertences do paciente e dos acompanhantes.

- **Troca de acompanhante:** se quem sai deixou pertences no armário, o armário fica laranja
  e aparece uma pendência até tudo ser entregue.
- **Alta:** o armário fica vermelho e a portaria vê a lista do que entregar. Cada entrega
  registra quem retirou, e dá para imprimir um comprovante com espaço para assinatura.
- **Liberar armário:** com tudo entregue, o armário vai para o histórico.

## Como rodar

Precisa só do [Node.js](https://nodejs.org) 18 ou mais novo. Não há nada para instalar com npm.

- **Windows:** dê dois cliques em `iniciar.bat`. O navegador abre em http://localhost:3001.
- **Linux/Mac:** `./iniciar.sh` ou `npm start`.

Deixe a janela do servidor aberta enquanto usa o sistema.

Outra porta: `PORT=3002 node server.js` (no Windows: `set PORT=3002` e depois `node server.js`).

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
