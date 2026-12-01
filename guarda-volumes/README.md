# GuardaFácil

**Desenvolvido por Esdras Peres Neves de Andrade.**

Sistema de controle de guarda-volumes (104 armários). Roda no próprio computador:
os dados ficam num arquivo local e funciona sem internet. O nome e o logotipo do
cliente (hospital/empresa) aparecem dentro do sistema.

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
   - **Windows (recomendado):** dê dois cliques em **`ligar-inicio-automatico.vbs`**.
     O sistema passa a rodar **escondido, sem a janela preta**, e inicia sozinho
     sempre que o Windows ligar.
   - **Windows, só desta vez:** dois cliques em `iniciar.vbs`, que também roda escondido.
   - **Com a janela preta (para ver erros):** `iniciar.bat`.
   - **Qualquer sistema:** abra o terminal nesta pasta e rode `npm start`.
4. Abra o navegador em **http://localhost:3000**.
5. Defina a **senha do Painel do Proprietário** (só você deve saber):
   `npm run dono -- senha UmaSenhaForte123`
6. Clique em **Cadastre-se** e crie a conta do administrador do hospital.
   **A primeira conta criada vira administradora e entra direto.** As contas
   seguintes ficam **aguardando aprovação** no Painel do Proprietário.

### Arquivos do Windows

| Arquivo | O que faz |
| --- | --- |
| `ligar-inicio-automatico.vbs` | Inicia agora e sempre que o Windows ligar, escondido |
| `desligar-inicio-automatico.vbs` | Para de iniciar sozinho com o Windows |
| `iniciar.vbs` | Inicia escondido (se já estiver rodando, só abre o navegador) |
| `parar.vbs` | Para o sistema |
| `iniciar.bat` | Inicia com a janela preta visível, útil para ver erros |

Rodando escondido, as mensagens do sistema ficam em `dados\servidor.log`.

> **Evite instalar dentro do OneDrive** (por exemplo, na Área de Trabalho sincronizada).
> A sincronização pode travar ou corromper o banco de dados. Prefira uma pasta como
> `C:\guarda-volumes`.

### Usar em outros computadores da rede

Com o sistema rodando, os outros computadores da mesma rede podem acessar
`http://IP-DESTE-COMPUTADOR:3000` (por exemplo `http://192.168.0.10:3000`).
Pode ser preciso liberar a porta 3000 no firewall do Windows.

## Painel do Proprietário (aprovar cadastros e bloquear o sistema)

Abra **`http://ENDERECO-DO-SISTEMA:3000/proprietario`** e entre com a senha do proprietário.
Lá você pode:

- **Aprovar ou recusar** as solicitações de cadastro. A página se atualiza sozinha
  a cada 30 segundos. Também dá para suspender, excluir ou trocar a função de
  qualquer conta.
- **Bloquear o sistema agora**, com uma mensagem personalizada, e desbloquear quando quiser.
  Enquanto estiver bloqueado, todos veem a tela "Sistema bloqueado". **Nenhum dado é apagado.**
- **Definir até quando a licença está paga** (botão "+30 dias"). Na data de
  vencimento o sistema **bloqueia sozinho**, mesmo se você não conseguir
  acessar a VPN. O administrador do hospital vê um aviso 7 dias antes.
- **Informar um contato**, que aparece no aviso e na tela de bloqueio.

### Acessar pela VPN a partir do seu computador

O painel é uma página do próprio sistema. Basta o seu computador alcançar o
computador do hospital onde o sistema roda:

- **VPN do hospital:** conecte na VPN e abra `http://IP-DO-COMPUTADOR-DO-SISTEMA:3000/proprietario`.
- **Sem VPN no hospital:** a opção mais simples é o **Tailscale** (gratuito para poucos
  aparelhos). Instale no computador do hospital e no seu, entre com a mesma conta e use o
  endereço `100.x.x.x` que o Tailscale mostra para o computador do hospital:
  `http://100.x.x.x:3000/proprietario`.

Para que o painel **só abra pela VPN**, inicie o sistema com a variável `DONO_IPS`.
Ela aceita IPs e faixas separados por vírgula. O próprio computador do sistema
sempre tem acesso.

```
# Windows (PowerShell) — só pelo Tailscale:
$env:DONO_IPS="100.64.0.0/10"; npm start
```

### Comandos do proprietário (no computador do sistema)

| Ação | Comando |
| --- | --- |
| Definir/trocar a senha do painel | `npm run dono -- senha NovaSenhaForte` |
| Ver a situação | `npm run dono -- status` |
| Definir a validade da licença | `npm run dono -- licenca 2026-12-31` |
| Remover a validade | `npm run dono -- licenca nenhuma` |
| Bloquear / desbloquear | `npm run dono -- bloquear` / `npm run dono -- desbloquear` |

> **Importante:** como o sistema roda no computador do hospital, alguém com
> conhecimento técnico e acesso a esse computador consegue mexer nos arquivos e
> remover o bloqueio. Deixe o bloqueio por falta de pagamento previsto no
> contrato com o hospital.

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
| Aprovar um cadastro | `npm run usuario -- aprovar email@exemplo.com` |

## Configurações opcionais

| Variável | Padrão | Para que serve |
| --- | --- | --- |
| `PORT` | `3000` | Porta do sistema |
| `DB_FILE` | `dados/guarda-volumes.db` | Onde fica o banco de dados |
| `ALLOW_SIGNUP` | `true` | Use `false` para desligar a tela de cadastro |
| `DONO_IPS` | (vazio = qualquer IP) | IPs/faixas que podem abrir o Painel do Proprietário |

Exemplo no Windows (PowerShell): `$env:ALLOW_SIGNUP="false"; npm start`

## Testes

```bash
npm test
```
