# Monitoramento e Controle de Acesso por Câmeras — Hospitais

Sistema que **encontra as câmeras IP da rede**, **reconhece os funcionários** na portaria e
registra **a hora de entrada e de saída**. Com isso calcula **quantas horas cada pessoa ficou
na unidade**. Tem **telas de monitoramento** para a central e envia **alertas pelo Telegram**.
É configurável para ser instalado em outros hospitais.

> Controle **interno** de permanência para a gestão. **Não substitui o ponto eletrônico
> oficial** (Portaria MTP 671/2021).

## O que já faz (Etapa 1)

| Função | Como |
|---|---|
| Descobrir câmeras | ONVIF + varredura das portas de vídeo + teste dos endereços RTSP de Intelbras, Hikvision, Dahua, Axis e genéricos |
| Cadastro de funcionários | Nome, matrícula, setor, cargo e 3 a 5 fotos do rosto (arquivo, câmera ao vivo ou webcam) |
| Entrada e saída | Reconhecimento facial nas câmeras da portaria; a câmera pode ser "só entrada", "só saída" ou "alterna" (mesma porta para entrar e sair) |
| Horas na unidade | Junta entrada → saída e calcula as horas; relatório por período e setor, exportável para Excel |
| Tela "Conferir" | Quando o sistema não tem certeza (máscara, ângulo ruim), a gestão confirma com um clique |
| Registro manual | Entrada/saída manual com motivo obrigatório (fica na auditoria) |
| Quem está na unidade | Lista em tempo real com o tempo de permanência |
| Tela de monitoramento | Página para TV/monitor da central: câmeras ao vivo, contagem, passagens e alertas (atualiza sozinha) |
| Alertas (tela + Telegram, configurado pelo próprio sistema) | Funcionário em portaria não autorizada · pessoa não cadastrada na portaria de funcionários · permanência acima de X horas sem saída · câmera fora do ar |
| LGPD | Login com perfis (Administrador, Gestão, Recepção, Segurança), auditoria de acessos, apagamento automático de fotos antigas, exclusão de cadastro com fotos; tudo roda **dentro da rede do hospital** |

**Próximas etapas:**
- **Etapa 2:** visitantes e acompanhantes (cadastro na recepção, tempo permitido, vínculo com o paciente).
- **Etapa 3:** escalas de trabalho (atraso e horas extras) e regras para áreas restritas.

## Instalação no Windows

1. Instale o **Python 3.11 ou mais novo** em https://www.python.org/downloads/.
   Na instalação, marque **"Add python.exe to PATH"**.
2. Baixe este projeto: no GitHub, botão **Code → Download ZIP**. Descompacte, por exemplo, em `C:\monitoramento`.
3. Dê dois cliques em **`instalar.bat`**. Ele instala tudo e baixa os modelos de reconhecimento (cerca de 40 MB).
4. Abra o **`config.yaml`** no Bloco de Notas e coloque o nome do hospital.
5. Dê dois cliques em **`iniciar.bat`**. O navegador abre em `http://localhost:8080`.
6. No primeiro acesso, crie o **usuário administrador**.

Os outros computadores da rede acessam por `http://IP-DESTE-COMPUTADOR:8080`. Libere a porta
8080 no Firewall do Windows, se ele pedir. Para usar **só neste computador**, coloque
`host: 127.0.0.1` no `config.yaml`.

> Linux: `./instalar.sh` e depois `.venv/bin/python -m camwatch`.

## Primeiros passos no sistema

1. **Câmeras → Portarias:** cadastre as 3 portarias. Marque **"Portaria de funcionários"**
   somente na entrada de funcionários.
2. **Câmeras → Descobrir câmeras na rede:** informe usuário e senha das câmeras
   (ex.: `admin:suasenha`, o mesmo usado no navegador) e clique em **Procurar**.
   O sistema identifica câmeras e **gravadores (DVR/NVR)**. Clique em **Adicionar todas as câmeras
   encontradas**: cada canal dos gravadores vira uma câmera.
3. Edite a(s) câmera(s) da portaria e escolha a **portaria** e a **função**. Ao escolher uma função
   com reconhecimento, a câmera passa sozinha para a imagem em alta qualidade:
   - mesma porta para entrar e sair → **"Entrada e saída (alterna)"**
   - uma câmera virada para quem entra e outra para quem sai → **"Só entrada"** / **"Só saída"**
   - câmeras que só aparecem nas telas → **"Só monitoramento"**
4. **Funcionários → Novo cadastro:** cadastre e adicione **3 a 5 fotos do rosto sem máscara**.
   Dá para capturar direto da câmera da portaria (a pessoa para de frente para ela).
5. Abra a **Tela de monitoramento** na TV da central.
6. Crie os usuários da gestão, da recepção e da segurança em **Usuários**.

## Câmeras ligadas a DVR/NVR (ex.: Intelbras MHDX 1016-C)

Câmeras analógicas (cabo coaxial) não têm IP próprio: o vídeo sai pelo **gravador**.
Em **Câmeras → Adicionar DVR / NVR**, informe:
- o IP do gravador, a porta RTSP (padrão 554) e o usuário/senha do DVR;
- os **canais da portaria** (ex.: `1`) e a portaria deles.

O sistema cadastra todos os canais de uma vez:
- **canais da portaria:** imagem em alta qualidade, com reconhecimento facial;
- **demais canais:** imagem leve, só para monitoramento.

Canais sem câmera aparecem "Sem imagem": desligue ou apague esses.

Endereço de um canal Intelbras/Dahua, para testar no VLC:
```
rtsp://USUARIO:SENHA@IP-DO-DVR:554/cam/realmonitor?channel=1&subtype=0
```
`channel` = número do canal · `subtype=0` alta qualidade · `subtype=1` imagem leve.
Para Hikvision: `/Streaming/Channels/101` (canal 1, alta) e `/Streaming/Channels/102` (canal 1, leve).

## Posição da câmera da portaria (muito importante)

O reconhecimento depende muito da câmera:

- **Altura do rosto**, de frente para quem passa, a **2–4 metros** da porta. Câmera de teto, muito
  alta ou muito longe erra muito.
- **Boa iluminação** no rosto, sem contraluz (porta de vidro com sol atrás atrapalha).
- Use o **stream principal** (alta resolução). O rosto precisa aparecer com pelo menos **60 pixels**.
- **Máscara:** a câmera deve ficar **antes** do ponto onde se coloca a máscara. Passagens incertas
  vão para a tela **Conferir**.

## Telegram (único envio para fora do computador)

O sistema roda **localmente**. A única comunicação com a internet é o envio dos alertas pelo
Telegram: o texto do alerta e a foto do rosto. O computador precisa acessar `api.telegram.org`.

Tudo é configurado pelo sistema, em **Telegram** (menu do administrador):
1. **Criar o bot:** no Telegram, fale com **@BotFather**, envie `/newbot`, copie o **token** e cole no sistema.
2. **Escolher o grupo:** crie um grupo com quem deve receber os alertas, adicione o bot, mande `/start`
   no grupo e clique em **Procurar grupos → Usar este**. Uma mensagem de teste é enviada.
3. **Escolher os alertas:** marque quais alertas vão para o Telegram. Todos continuam aparecendo nas telas do sistema.

## Problemas comuns

**A descoberta acha a câmera, mas aparece "Usuário/senha não aceitos"**
- Informe no campo **Usuário e senha das câmeras** no formato `admin:SuaSenha` (um por linha). Ou
  preencha usuário e senha ao lado da câmera e clique em **Adicionar**: o sistema testa antes de salvar.
- Confira a senha entrando na câmera pelo navegador (`http://IP-da-câmera`) ou no app do NVR.
- Câmeras **ligadas a um NVR/DVR** às vezes usam a senha do gravador, não a de fábrica.
- **Muitas tentativas erradas bloqueiam a conta** na câmera por alguns minutos (Intelbras e
  Hikvision). Se isso acontecer, espere uns 30 minutos e tente com a senha certa.
- Em algumas câmeras é preciso **ativar o RTSP/ONVIF** e criar um usuário ONVIF no menu
  *Rede → Serviços* ou *Rede → Integração*.

**Esqueci a senha do sistema**
Dê dois cliques em `nova-senha.bat` e informe o login (ex.: `admin`).

**A câmera aparece "Sem imagem"**
Teste o endereço RTSP no VLC (*Mídia → Abrir fluxo de rede*). Se não abrir no VLC, o endereço ou a senha estão errados.

## Ajustes finos (`config.yaml`)

- `limiar_confirmado` / `limiar_conferir`: rigor do reconhecimento. Se reconhecer a pessoa errada,
  **aumente** o `limiar_confirmado` (ex.: 0.45). Se for muita coisa para "Conferir", cadastre mais fotos.
- `intervalo_mesma_passagem_s`: tempo em que a mesma pessoa diante da câmera conta como uma
  passagem só (padrão 90 s).
- `alerta_permanencia_horas`: alerta quando o funcionário passa disso sem registrar saída.
- `dias_guardar_fotos_eventos` / `dias_guardar_desconhecidos`: por quantos dias as imagens ficam guardadas (LGPD).

## LGPD — atenção do hospital

O rosto é **dado biométrico (dado pessoal sensível)**. Antes de usar com os funcionários, o hospital deve:
- definir a base legal com o jurídico e o **Encarregado (DPO)** e registrar no RIPD;
- **informar os funcionários** (termo de ciência) e sinalizar as áreas com câmeras;
- restringir quem tem acesso (perfis de usuário) e acompanhar a tela de **Auditoria**;
- fazer **backup** da pasta `dados/` em local seguro (ela contém banco e fotos).

## Hardware

Um PC comum (Core i5 ou Ryzen 5, 8 GB de RAM) dá conta das câmeras de portaria. As câmeras de
"Só monitoramento" quase não usam processador. Não precisa de placa de vídeo.

## Para desenvolvedores

```
camwatch/
  descoberta.py   descoberta ONVIF/RTSP
  faces.py        detecção (YuNet) e reconhecimento (SFace), modelos do OpenCV Zoo
  cameras.py      uma thread por câmera, reconexão automática
  acesso.py       regras de entrada/saída, permanências, jornada, alertas
  alertas.py      alertas na tela + Telegram
  web.py          site (Flask) + templates/
tests/test_sistema.py   teste de ponta a ponta com vídeo sintético
```
