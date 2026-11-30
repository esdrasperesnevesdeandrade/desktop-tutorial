# Guarda Volumes HMP — versão local

Controle dos 104 armários do guarda-volumes do Hospital Memorial de Pernambuco.
É uma cópia do app feito no Base44, mas roda no seu computador: os dados ficam num
arquivo local e o sistema funciona sem internet.

## Telas

- **Armários**: os 104 armários (verde = livre, laranja = ocupado), com busca por
  número, colaborador ou setor. Clique num armário livre para ocupar ou num ocupado
  para liberar.
- **Histórico**: todos os usos já encerrados, com busca.
- **Relatórios** (só administradores): filtros por data, colaborador e setor, e o
  botão **Gerar PDF**, que abre o relatório pronto para imprimir ou salvar em PDF.
- **Dashboard**: taxa de ocupação, usos de hoje, tempo médio, gráficos e últimos usos.

## Como instalar e rodar

1. Instale o **Node.js 22.13 ou mais novo** (versão LTS) em <https://nodejs.org>.
   Não é preciso instalar mais nada: o sistema não tem dependências.
2. Baixe esta pasta (`guarda-volumes`) para o computador.
3. Inicie o sistema:
   - **Windows:** dê dois cliques em `iniciar.bat`.
   - **Qualquer sistema:** abra o terminal nesta pasta e rode `npm start`.
4. Abra o navegador em **http://localhost:3000**.
5. Clique em **Cadastre-se** e crie a sua conta. **A primeira conta criada vira
   administradora.** As contas seguintes são de usuários comuns.

Para parar o sistema, feche a janela do terminal ou aperte `Ctrl + C`.

### Usar em outros computadores da rede

Com o sistema rodando, os outros computadores da mesma rede podem acessar
`http://IP-DESTE-COMPUTADOR:3000` (por exemplo `http://192.168.0.10:3000`).
Pode ser preciso liberar a porta 3000 no firewall do Windows.

## Dados e backup

Tudo fica no arquivo `dados/guarda-volumes.db`. Para fazer backup, pare o
sistema e copie a pasta `dados`.

## Gerenciar usuários

Rode estes comandos no terminal, dentro desta pasta:

| Ação | Comando |
| --- | --- |
| Listar usuários | `npm run usuario -- listar` |
| Trocar a senha de alguém | `npm run usuario -- senha email@exemplo.com NovaSenha` |
| Tornar administrador | `npm run usuario -- admin email@exemplo.com` |
| Tornar usuário comum | `npm run usuario -- comum email@exemplo.com` |

## Configurações opcionais

| Variável | Padrão | Para que serve |
| --- | --- | --- |
| `PORT` | `3000` | Porta do sistema |
| `DB_FILE` | `dados/guarda-volumes.db` | Onde fica o banco de dados |
| `ALLOW_SIGNUP` | `true` | Use `false` para bloquear novos cadastros depois de criar as contas |

Exemplo no Windows (PowerShell): `$env:ALLOW_SIGNUP="false"; npm start`

## Testes

```bash
npm test
```
