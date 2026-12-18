# Rodar o agente num servidor próprio (PC velho em casa ou no escritório)

Alternativa à Railway: o agente roda 24 horas num computador seu, sem mensalidade de hospedagem.
A Meta exige um endereço **HTTPS** público para o webhook. Aqui ele vem do **Cloudflare Tunnel**:
o servidor abre uma conexão de dentro para fora até a Cloudflare, então **não é preciso abrir
portas no roteador**, ter IP fixo, nem mexer com certificado.

```
Cliente no WhatsApp → Meta → https://agente.seudominio.com.br (Cloudflare)
                                   ↓  túnel (sai do servidor, não entra)
                         PC velho: [tunel-cloudflare] → [agente-whatsapp]
```

> Os nomes dos menus da Cloudflare mudam de vez em quando. O caminho geral é sempre:
> criar túnel → copiar o token → apontar um endereço público para `http://agente:3000`.

## Quando vale a pena (e quando não)

| | Servidor próprio | Railway |
|---|---|---|
| Custo mensal | Só energia (um PC velho gasta ~30–60 W) + domínio (~R$ 40/ano) | ~US$ 5/mês |
| Se cair a luz ou a internet | O agente fica fora do ar até voltar | Continua no ar |
| Manutenção | Sua (atualizações, disco, backup) | Da Railway |

Para **vender o agente para clientes**, o servidor caseiro serve bem para começar e testar.
Quando houver clientes pagando, use pelo menos um **nobreak** e um backup fora do PC,
ou migre os clientes para a nuvem (o mesmo `docker-compose.yml` roda em qualquer VPS).

## O que você precisa

- **Um PC** com pelo menos 2 GB de RAM e 20 GB de disco, de preferência ligado no cabo de rede (não Wi-Fi).
- **Um pendrive** de 4 GB ou mais para instalar o sistema.
- **Um domínio** seu (ex.: `suaempresa.com.br`, registrado no registro.br) com o DNS na **Cloudflare** (plano gratuito).
- **Conta gratuita na Cloudflare** (https://dash.cloudflare.com).
- As credenciais da Meta e da Anthropic (veja `CONFIGURAR-META.md`, passos 1 a 4).

## 1. Instalar o Ubuntu Server

1. Baixe o **Ubuntu Server LTS** em https://ubuntu.com/download/server.
2. Grave no pendrive com o **balenaEtcher** (https://etcher.balena.io) ou o **Rufus** (Windows).
3. Ligue o PC pelo pendrive (tecla F12, F11, F8 ou Esc na hora de ligar, depende da marca) e instale:
   - Idioma: Português (ou English). Teclado: Portuguese (Brazil).
   - Rede: deixe em DHCP.
   - Disco: **Use an entire disk** (apaga tudo que havia no PC).
   - Crie seu usuário e senha. **Marque "Install OpenSSH server"** para administrar de outro computador.
   - Não precisa marcar nenhum pacote extra.
4. Reinicie, tire o pendrive e entre com seu usuário.

**Deixar o PC ligar sozinho quando a luz voltar:** entre na BIOS (Del ou F2 ao ligar) e procure
**"Restore on AC Power Loss"** (ou "AC Back", "After Power Failure") → **Power On**.

**Administrar de outro computador:** no servidor, rode `ip -4 addr` e anote o IP (ex.: `192.168.0.50`).
No seu computador: `ssh seu-usuario@192.168.0.50`. Para o IP não mudar, reserve-o no roteador (DHCP reservation).

Atualize o sistema e ative as atualizações de segurança automáticas:

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y unattended-upgrades git
sudo dpkg-reconfigure -plow unattended-upgrades   # responda "Sim"
```

Ative o firewall (só libera o SSH, e só para a rede de casa):

```bash
sudo ufw allow from 192.168.0.0/16 to any port 22 proto tcp
sudo ufw enable
```

> Se a sua rede for `10.x.x.x`, troque `192.168.0.0/16` por `10.0.0.0/8`.

## 2. Instalar o Docker

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
```

Saia (`exit`) e entre de novo para valer. Teste com `docker run --rm hello-world`.

O Docker já vem configurado para iniciar junto com o sistema.

## 3. Baixar o agente e preencher as configurações

```bash
cd ~
git clone https://github.com/thalisonsilva/agente-ia-.git agente
cd agente
cp .env.example .env
chmod 600 .env
nano .env
```

> Se o repositório for privado, o `git clone` vai pedir usuário e senha: use seu usuário do GitHub
> e um **token** (github.com → Settings → Developer settings → Personal access tokens) no lugar da senha.

No `nano`, preencha as mesmas variáveis do passo 3 do `DEPLOY-RAILWAY.md` (Anthropic, Meta e atendentes).
O `CLOUDFLARE_TUNNEL_TOKEN` vem no próximo passo. Para salvar: **Ctrl+O**, Enter, **Ctrl+X**.

Não precisa mexer em `PORT` nem `ARQUIVO_DADOS`: o `docker-compose.yml` já define os valores certos.

## 4. Criar o Cloudflare Tunnel

**4.1. Colocar o domínio na Cloudflare** (só na primeira vez)

1. No painel da Cloudflare: **Add a domain** (Adicionar site) → digite seu domínio → plano **Free**.
2. A Cloudflare mostra dois **nameservers** (ex.: `ana.ns.cloudflare.com`).
3. No **registro.br** → seu domínio → **DNS** → **Alterar servidores DNS** → cole os dois nameservers.
4. Espere a Cloudflare dizer que o domínio está **Active** (minutos a algumas horas).

**4.2. Criar o túnel**

1. No painel, abra **Zero Trust** → **Networks** → **Tunnels** (pode aparecer como **Connectors → Cloudflare Tunnels**).
2. **Create a tunnel** → tipo **Cloudflared** → nome: `agente-whatsapp` → **Save**.
3. Na tela de instalação, escolha **Docker**. Aparece um comando com `--token eyJh...`.
   Copie **só o token** (o texto longo depois de `--token`).
4. No servidor, cole no `.env`: `CLOUDFLARE_TUNNEL_TOKEN=eyJh...`
5. Continue no painel até **Public Hostname** (ou **Published application routes**) e preencha:
   - **Subdomain:** `agente` &nbsp; **Domain:** seu domínio
   - **Type / Service:** `HTTP` &nbsp; **URL:** `agente:3000`
6. **Save**.

> `agente:3000` é o nome do serviço do agente dentro do Docker; o túnel e o agente conversam por dentro.
> Não use `localhost` aqui.

## 5. Subir tudo

```bash
cd ~/agente
docker compose up -d --build
```

A primeira vez demora alguns minutos (monta a imagem). Confira:

```bash
docker compose ps                 # os dois devem estar "Up"; o agente "(healthy)"
curl http://localhost:3000        # deve responder "Agente de atendimento ... no ar"
docker compose logs -f            # Ctrl+C para sair
```

Abra no navegador `https://agente.seudominio.com.br`: deve aparecer a mesma mensagem.
No painel da Cloudflare, o túnel deve ficar **Healthy**.

## 6. Ligar à Meta

No painel da Meta (passo 5 do `CONFIGURAR-META.md`):

- **URL de callback:** `https://agente.seudominio.com.br/webhook`
- **Token de verificação:** o mesmo valor de `WHATSAPP_VERIFY_TOKEN`
- Assine o campo **messages**.

Mande "Oi" para o número do WhatsApp: o menu deve chegar.

## Reinício automático

Já vem configurado, você não precisa fazer nada:

- Os dois serviços têm `restart: unless-stopped`: se o agente travar, o Docker o reinicia; quando o PC
  liga, o Docker sobe os dois sozinho (a menos que você tenha dado `docker compose down`/`stop`).
- O agente tem um **healthcheck** (testa o endereço `/` a cada 30 s). `docker compose ps` mostra `healthy` ou `unhealthy`.
- Os logs são limitados a 50 MB por serviço, para não lotar o disco.
- Com a BIOS em "Power On" (passo 1), o PC volta sozinho depois de uma queda de luz.

Teste uma vez: `sudo reboot`, espere 2 minutos e mande uma mensagem no WhatsApp.

## Backups

Tudo que importa está em três lugares: `data/banco.json` (protocolos e conversas), `.env` (senhas)
e `empresa.md` (dados da empresa). O script `scripts/backup.sh` compacta os três e guarda 30 dias.

Teste manualmente:

```bash
cd ~/agente
./scripts/backup.sh
ls ~/backups-agente
```

Agende para todo dia às 3h:

```bash
crontab -e
```

Escolha o `nano` se perguntar e adicione no final (troque `seu-usuario`):

```
0 3 * * * /home/seu-usuario/agente/scripts/backup.sh >> /home/seu-usuario/backups-agente/backup.log 2>&1
```

**Importante: backup no mesmo PC não protege contra disco queimado ou roubo.** Copie para fora, por exemplo:

- Um **pendrive/HD externo** sempre ligado: `./scripts/backup.sh /media/seu-usuario/HD/backups-agente`
  (o HD precisa estar montado sempre no mesmo caminho).
- Ou de vez em quando, do seu computador: `scp -r seu-usuario@192.168.0.50:~/backups-agente .`

Os backups contêm o `.env` com as senhas: guarde-os com o mesmo cuidado.

**Restaurar** (num servidor novo, depois dos passos 1 a 3):

```bash
cd ~/agente
docker compose down
tar -xzf ~/backups-agente/agente-AAAA-MM-DD_HHMM.tar.gz -C ~/agente
docker compose up -d
```

## Manutenção

| Tarefa | Comando (dentro de `~/agente`) |
|---|---|
| Atualizar para a versão nova do código | `git pull && docker compose up -d --build` |
| Mudar uma variável do `.env` | edite o `.env` e rode `docker compose up -d` |
| Ver os logs do agente | `docker compose logs -f agente` |
| Ver os logs do túnel | `docker compose logs -f tunel` |
| Reiniciar | `docker compose restart` |
| Parar tudo | `docker compose down` |
| Atualizar a imagem do túnel | `docker compose pull tunel && docker compose up -d` |
| Limpar imagens antigas (libera disco) | `docker image prune -f` |
| Ver espaço em disco | `df -h /` |

## Segurança, resumida

- Nenhuma porta do roteador é aberta; o agente só escuta em `127.0.0.1` (o próprio PC).
- Preencha `WHATSAPP_APP_SECRET`: com ele o agente recusa chamadas ao webhook que não vieram da Meta.
- O `.env` fica com permissão `600` (só seu usuário lê) e nunca vai para o GitHub.
- Mantenha as atualizações automáticas do Ubuntu ligadas e rode o "Atualizar" da tabela acima de vez em quando.
- Use uma senha forte no usuário do servidor. Melhor ainda: entre por SSH com chave e desligue o login por senha.

## Problemas comuns

| Sintoma | Causa provável |
|---|---|
| `docker compose up` diz "Preencha CLOUDFLARE_TUNNEL_TOKEN" | Falta o token do passo 4.2 no `.env` |
| Agente fica `unhealthy` ou reiniciando | `docker compose logs agente`; geralmente falta alguma variável obrigatória |
| Túnel aparece "Down"/"Inactive" na Cloudflare | `docker compose logs tunel`; token errado ou sem internet |
| Endereço abre com erro **502 Bad Gateway** | No Public Hostname, o serviço deve ser `HTTP` + `agente:3000` (não `localhost`) |
| Meta não verifica o webhook | URL sem `/webhook` no final, ou `WHATSAPP_VERIFY_TOKEN` diferente nos dois lados |
| Parou de funcionar depois de uma queda de luz | Confira se o PC ligou sozinho (BIOS) e rode `docker compose ps` |
