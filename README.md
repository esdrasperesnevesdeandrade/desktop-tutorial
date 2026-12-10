# AcessoRemoto

Um sistema de acesso remoto simples, no estilo AnyDesk: veja e controle outro computador pelo navegador usando **ID + senha**.

```
 [Navegador]  <--- WebSocket --->  [Servidor]  <--- WebSocket --->  [Agente]
  vê a tela e                      faz a ponte                     PC acessado:
  manda mouse/teclado              (não guarda nada)               envia a tela
```

| Parte | Pasta | Onde roda |
|---|---|---|
| Servidor | `servidor/` | Uma máquina que os dois lados alcançam (VPS, ou um PC da rede local) |
| Agente | `agente/` | O computador que será acessado (Windows, Linux ou Mac) |
| Visualizador | `servidor/static/index.html` | Qualquer navegador: abra o endereço do servidor |

## Como usar

### 1. Inicie o servidor

```bash
cd servidor
pip install -r requirements.txt
python servidor.py --porta 8080
```

### 2. Inicie o agente no computador que será acessado

```bash
cd agente
pip install -r requirements.txt
python agente.py --servidor http://IP_DO_SERVIDOR:8080
```

Abre uma janela mostrando o **ID** (9 dígitos, sempre o mesmo naquele PC) e uma **senha** aleatória.

### 3. Conecte pelo navegador

Abra `http://IP_DO_SERVIDOR:8080`, digite o ID e a senha e clique em **Conectar**.
O dono do computador remoto vê um aviso e precisa clicar em **Sim** para liberar o acesso.

## Opções do agente

| Opção | O que faz |
|---|---|
| `--senha MINHASENHA` | Usa uma senha fixa em vez de gerar uma aleatória |
| `--sem-confirmacao` | Libera o acesso só com a senha, sem perguntar (para acessar **seus próprios** PCs). Use com `--senha` forte |
| `--console` | Roda sem janela, só no terminal |
| `--fps 10` | Quadros por segundo |
| `--qualidade 60` | Qualidade da imagem (1 a 95). Valores menores usam menos internet |
| `--largura 1366` | Largura máxima da imagem enviada |

## Segurança

- Todo acesso exige a senha. Depois de 5 senhas erradas, o agente bloqueia novas tentativas por 60 segundos.
- Por padrão, cada conexão precisa ser **aceita** na tela do computador remoto.
- Durante a sessão, a janela do agente fica em primeiro plano, avisando **SESSÃO ATIVA**, e tem o botão **Encerrar sessão**.
- **Na internet, use HTTPS.** Coloque o servidor atrás de um proxy com certificado (Caddy ou Nginx com Let's Encrypt) e use `--servidor https://seu-dominio`. Sem isso, a imagem e a senha trafegam sem criptografia. Na rede local, `http` funciona.

Exemplo com Caddy (o certificado é automático):

```
seu-dominio.com {
    reverse_proxy localhost:8080
}
```

## Limitações (versão simples)

- Só o monitor principal é transmitido.
- Não tem transferência de arquivos, área de transferência nem áudio.
- No Windows, telas de administrador (UAC) e a tela de login não podem ser controladas por um programa comum.
- No Mac, é preciso liberar o Python em *Ajustes > Privacidade > Gravação de Tela* e *Acessibilidade*.
- No Linux, funciona em sessões X11. No Wayland, a captura e o controle são bloqueados.
