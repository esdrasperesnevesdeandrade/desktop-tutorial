# Campeonato da Torcida: como colocar na sua live (Windows + TikTok LIVE Studio)

## 1. Instalar uma vez

1. Instale o **Node.js** (versão LTS) em https://nodejs.org. Pode ir clicando em "Próximo" até o fim.
2. Baixe esta pasta `tiktok-campeonato` inteira para o seu computador, por exemplo em `Documentos\tiktok-campeonato`.
   Ela precisa ter estes arquivos: `index.html`, `servidor.mjs`, `package.json` e `INICIAR.bat`.

## 2. Toda vez que for fazer live

1. **Primeiro entre ao vivo** pelo TikTok LIVE Studio.
2. Dê dois cliques em **`INICIAR.bat`**.
   - Na primeira vez ele instala o que falta (leva cerca de 1 minuto) e pergunta seu **usuário do TikTok**, sem o @.
     O usuário fica salvo no arquivo `usuario.txt`. Para trocar de usuário, apague esse arquivo.
   - Abre uma janela preta: **deixe ela aberta durante a live**. É ela que lê os comentários e presentes.
   - Abre também uma janela do Edge com o jogo, já no formato vertical.
3. Na janela preta deve aparecer: `Conectado na live de @seuusuario`.
   Se aparecer "ainda não conectou", confira se você já está ao vivo. O programa tenta de novo sozinho a cada 30 segundos.

## 3. Mostrar o jogo na live (TikTok LIVE Studio)

1. No LIVE Studio, deixe a cena no modo **vertical (retrato)**.
2. Adicione uma fonte do tipo **Captura de janela** e escolha a janela do Edge chamada **"Campeonato da Torcida"**.
3. Arraste os cantos da captura para ela ocupar a tela toda.
4. Não minimize a janela do Edge. Ela pode ficar atrás de outras janelas, mas minimizada a captura pode ficar preta.

Dica: coloque uma música de fundo no LIVE Studio e apareça de vez em quando. Lives 100% paradas podem perder alcance.

## Som

- **Narrador:** fala o time e agradece a cada presente, anuncia o vencedor da rodada e o campeão.
- **Torcida ao fundo:** burburinho de estádio gerado pelo próprio jogo (sem arquivo e sem direitos autorais). Cresce a cada presente, explode quando um time vence, e tem apito na largada e no fim da rodada.
- **Som de cada time (opcional):** veja `sons\LEIA-ME.txt`.
- No LIVE Studio, deixe ligado o **áudio do computador** para o som ir para a live.
- Se aparecer o botão vermelho "Clique aqui para ativar o som" na janela do jogo, clique uma vez.
- Volume da torcida e liga/desliga de cada som: no painel em http://localhost:8787.

## Como funciona a temporada

1. **10 rodadas** de pontos corridos: os 20 times correm e somam pontos na tabela.
2. **Semifinal:** os **10 primeiros** da tabela correm. Só os **2 primeiros** a encher a barra passam.
3. **Grande final mano a mano:** os 2 finalistas se enfrentam, e **presente vale em dobro**. Quem vencer é o **campeão**.
4. Depois da festa do campeão, começa uma nova temporada sozinha.

Dá para mudar quantos times vão para a semifinal e para a final no bloco **CONFIGURAÇÃO** do `index.html`.

## Postagem do campeão (para o feed)

A cada campeão, o jogo salva sozinho na pasta **`campeoes`**:
- **`T1_FLA_....png`**: imagem vertical (1080×1920) pronta para postar, com escudo, campanha, craque e torcida campeã.
- **`T1_FLA_....txt`**: o texto da postagem, com hashtags.
- **`HISTORICO.md`**: a lista de todos os campeões.

O texto também aparece no painel (http://localhost:8787), com o botão **"Copiar texto da postagem"**.

## Como o público joga

- Comenta o **número (1 a 20)** ou o **nome/apelido** do time (mengão, galo, timão, verdão…) para entrar na torcida.
- **Curtidas** empurram a barra do time.
- **Presentes** dão TURBO. Presentes mais caros dão mais turbo e contam mais para virar o **Craque da Torcida**.
- Seguir e compartilhar também dão força.

## Testar sem estar ao vivo

- Abra o `index.html` direto no navegador: o jogo roda com espectadores simulados e um painel de teste.
- Ou, numa janela de comando nesta pasta, rode `npm run teste`: o programa manda eventos falsos para o jogo, para você conferir a ligação.

## Ajustes

No começo do `index.html`, no bloco **CONFIGURAÇÃO**, dá para mudar:
número de rodadas, pontos por colocação, tempos de cada fase, e nomes, cores e apelidos dos times.

O campeonato da live fica salvo no Edge. Para ver o painel de controle (pular fase, zerar campeonato), com o programa rodando abra **http://localhost:8787** no Edge, sem o `#limpo` no fim.

## Avisos

- A leitura da live usa a biblioteca não oficial `tiktok-live-connector`, que depende de um serviço gratuito de terceiros (Euler Stream).
  Se o TikTok mudar algo, ela pode parar de funcionar até ser atualizada.
- Use só nomes e cores dos clubes, sem escudos oficiais, para evitar denúncia por marca registrada.
