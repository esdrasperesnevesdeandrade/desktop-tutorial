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

## Como a portaria trabalha

- **Abrir armário:** "Novo paciente" mostra os internados do MV; o porteiro escolhe o paciente
  e um **armário livre** da lista. Os acompanhantes vêm do MV.
- **Troca de acompanhante:** é feita **na recepção, no MV**. O sistema percebe a troca e
  **sinaliza** a portaria com o número e o **local do armário**. O porteiro clica em **Ciente**.
  Se quem saiu deixou pertences, o aviso continua até a entrega.
- **Alta:** vem do MV e vira pendência para entregar os pertences.
- **Foto do pertence:** ao guardar, clique em **Foto** (webcam, câmera do tablet/celular ou arquivo).
  A miniatura aparece na ficha (clique para ampliar) e no comprovante de entrega. Dá para
  adicionar a foto depois, no botão **Foto** do item. As fotos ficam em `dados/fotos`.
- **Exceções:** cadastro de paciente sem MV, acompanhante manual, saída manual e alta manual
  ficam escondidos em "Exceções" e exigem um **motivo**, registrado no histórico com o nome de quem fez.

## Login e administração

- **Primeiro acesso:** ao abrir o sistema pela primeira vez, a tela pede para criar o
  **administrador**.
- **Novos usuários:** a pessoa clica em "Solicitar acesso" na tela de login. O pedido fica
  aguardando até o administrador autorizar em **Administração** (como porteiro ou como admin).
  O administrador também pode criar usuários direto, bloquear, trocar a senha ou remover.
- **Administração** (só admin): usuários, **armários** (número e local) e **conexão com o MV**. Restaurar backup também é só do admin.
- Cada registro no histórico mostra quem fez (pelo login).
- Senhas guardadas só como hash em `dados/usuarios.json`. A sessão dura 12 horas; reiniciar o
  servidor pede login de novo. 5 senhas erradas seguidas bloqueiam por 1 minuto.
- Esqueceu a senha do único admin? Pare o sistema, apague `dados/usuarios.json` e abra de novo:
  ele pede para criar o administrador (os pacientes não são apagados).

### Esvaziar armários (administrador)

Em **Administração > Armários**, cada armário ocupado tem o botão **Esvaziar**. Para esvaziar vários de uma vez, marque os armários (ou use a caixa do título para marcar todos) e clique em **Esvaziar marcados**.

O sistema pede um **motivo**. Os pertences que ainda estavam guardados ficam como *retirados pela administração* e o armário fica livre. O motivo e o nome do administrador ficam no histórico do paciente, em **Armários liberados**.

Armários ocupados com um número que não está cadastrado também aparecem na lista, com a indicação "não cadastrado", para poder esvaziar.

## Integração com o MV

O sistema lê do banco do MV (Oracle) **só com SELECT** — nunca grava nada no MV:

- **Novo paciente:** abre a lista de internados do MV; o porteiro escolhe o paciente e
  informa só o armário e o acompanhante.
- **Alta:** quando a alta é lançada no MV, o armário vira pendência na portaria sozinho
  (com aviso sonoro). O botão de alta manual continua como reserva.
- **Troca de leito:** o leito do paciente é atualizado pelo MV.

### Configurar

1. Peça ao TI um **usuário Oracle só de leitura** com acesso a `DBAMV.ATENDIME`,
   `DBAMV.PACIENTE`, `DBAMV.LEITO`, `DBAMV.UNID_INT` e `DBAMV.VDIC_MOVIMENTA_VISITA_ACOM`, e o endereço do banco.
2. Entre como administrador, abra **Administração > Conexão com o MV**, preencha usuário,
   senha e conexão (formato `IP:1521/SERVICO`) e clique em **Testar e salvar**.
   A tela salva o `mv.config.json` (que não vai para o Git) e mostra quantos internados achou.
3. O sistema consulta o MV a cada 60 segundos. Se algo falhar, o motivo aparece no topo da tela
   e no `diagnostico.bat`.

As consultas usadas estão em `mv.js`. Cada hospital pode ter regras próprias
(por exemplo, tipos de atendimento diferentes de `'I'`); para trocar sem mexer no código,
coloque `"consultas": {"internados": "SELECT ...", "altas": "SELECT ..."}` no
`mv.config.json`, mantendo os mesmos nomes de colunas (`ATENDIMENTO`, `PRONTUARIO`, `NOME`,
`LEITO`, `UNIDADE`, `DT_INTERNACAO` / `ATENDIMENTO`, `DT_ALTA`, `HR_ALTA`).

Oracle 11g ou mais antigo: instale o Oracle Instant Client e informe a pasta em
`"clienteOracle"` no `mv.config.json`.

### Acompanhantes do MV

Vêm da view `DBAMV.VDIC_MOVIMENTA_VISITA_ACOM` (entrada e saída de acompanhantes na recepção).
A consulta está em [`sql/acompanhantes.sql`](sql/acompanhantes.sql) e já é o padrão: o usuário do
banco só precisa de leitura nessa view. Ela traz os acompanhantes **sem saída registrada**
(`VISITANTE_ACOMPANHANTE = 'A'`) de pacientes internados sem alta.

Para mudar, edite em **Administração > Conexão com o MV > Consultas ao MV (para o TI)**
(em branco volta ao padrão). Se a consulta de acompanhantes falhar, internados e altas continuam
funcionando e o erro aparece na ficha e no "Testar e salvar".

### Testar sem o MV (simulação)

```
set MV_SIMULACAO=1
node server.js
```

(Linux/Mac: `MV_SIMULACAO=1 node server.js`.) A lista vem de `mv.simulacao.json`. Para simular
uma alta, preencha `"DT_ALTA": "2026-12-08T10:00:00"` em um paciente; para simular uma troca
na recepção, mude o nome em `ACOMPANHANTES`. Salve o arquivo e espere até 1 minuto.

## Rodar escondido e iniciar junto com o Windows

No computador da portaria, dê dois cliques em **`instalar-inicializacao.bat`** (uma vez só). Ele:

- faz o sistema rodar **sem a janela preta**, com acesso pela rede e cadeado (o mesmo modo do `iniciar-rede.bat`);
- faz o sistema **iniciar sozinho** sempre que alguém entrar no Windows desse PC;
- cria o atalho **Guarda-volumes** na Área de Trabalho para abrir o sistema;
- reinicia o sistema sozinho em 10 segundos se ele cair.

Outros arquivos:

- **`parar.bat`**: para o sistema que está rodando escondido.
- **`remover-inicializacao.bat`**: tira o sistema da inicialização do Windows e para o sistema.
- **`dados\servidor.log`**: registro do que o sistema mostraria na janela preta, como endereços, erros e conexão com o MV.

Depois de atualizar os arquivos do sistema, rode o `instalar-inicializacao.bat` de novo. Ele para a versão antiga e inicia a nova.

Observação: o sistema inicia quando alguém **entra** no Windows. Deixe o PC da portaria com login automático ou sempre logado.

## Onde ficam os dados

- `dados/pacientes.json` — todos os registros, gravados a cada alteração.
- `dados/backups/pacientes-AAAA-MM-DD.json` — uma cópia por dia, automática.
- `dados/fotos/` — fotos dos pertences. O botão **Salvar backup** não inclui as fotos:
  para um backup completo, copie a pasta `dados` inteira.
- O botão **Salvar backup** baixa um arquivo; **Restaurar** carrega um backup
  (antes de restaurar, o servidor guarda uma cópia do estado atual em `dados/backups`).

A pasta `dados/` tem informações de pacientes: ela não vai para o Git.

## Acesso de outros computadores da rede (com cadeado 🔒)

No computador onde o sistema roda (o "servidor"):

1. **Uma vez só:** dê dois cliques em `liberar-firewall.bat` e aceite o pedido de administrador.
   Ele libera a porta 3001 no Firewall do Windows **só para computadores da mesma rede local**.
2. **Sempre:** inicie pelo `iniciar-rede.bat` (em vez do `iniciar.bat`). Ele liga o **HTTPS**
   (cadeado) e a janela mostra o endereço para os outros PCs, por exemplo `https://192.168.0.50:3001`.
   Na primeira vez, o Windows pergunta se confia no certificado *Guarda-volumes - certificado local*:
   clique em **Sim**.

Em **cada outro computador**, uma vez só, instale o cadeado:

- Abra `http://IP-DO-SERVIDOR:3001` (com **http**, sem o "s"). Aparece uma página explicando:
  baixe o **instalador do cadeado**, dê dois cliques e responda **Sim** quando o Windows perguntar.
  (Ou rode o `instalar-certificado.bat` desta pasta e digite o IP do servidor.)
- Feche todas as janelas do navegador e abra `https://IP-DO-SERVIDOR:3001`. O cadeado aparece
  e a **webcam funciona** no botão Foto.

Por que isso: o navegador só libera a webcam em conexão segura. O sistema cria sozinho um
certificado próprio (fica em `dados/https`), válido por 10 anos. Se o IP do servidor mudar, o
sistema refaz o certificado do servidor e os outros PCs **não** precisam reinstalar nada.
Se apagar a pasta `dados/https`, todos os PCs precisam instalar o cadeado de novo.

Dicas:
- Use **Google Chrome** ou **Microsoft Edge**. O Firefox tem lista própria de certificados.
- O computador servidor precisa ficar ligado e com a janela do sistema aberta.
- Peça ao TI um **IP fixo** para o servidor, senão o endereço pode mudar.
- Se não abrir em outro PC: confira se os dois estão na mesma rede e se há outro firewall/antivírus
  bloqueando a porta 3001.
- Em tablet/celular o botão Foto também pode usar a câmera do aparelho pela escolha de arquivo.

