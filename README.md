# PLR Price Alert

Bot leve que monitora o preço do **WPRL (Wrapped Pearl / PLR)** no Uniswap via DexScreener e manda embed no Discord quando o preço estiver bom.

Zero dependências npm — só Node.js 18+.

> English: lightweight Node.js bot that watches the WPRL/PLR price on Uniswap via DexScreener and posts a Discord embed when the price looks good. Zero npm dependencies.

## O que ele faz

- Monitora só **PLR (WPRL)** no par USDC/Ethereum
- **≥ $0.85** → embed **uma vez** (re-arma se o preço cair abaixo de $0.85)
- **≥ $0.87** → embed + **@here a cada 5 min** enquanto continuar acima
- Embed com preço, variação 24h, liquidez, volume, market cap e link pro DexScreener

## Setup rápido

### 1. Webhook do Discord

1. Abra o canal onde quer receber os pings
2. Configurações do canal → Integrações → Webhooks → Novo webhook
3. Copie a URL

### 2. Configurar

```bash
cd plr-price-alert
cp .env.example .env
```

Edite pelo menos:

```env
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/SEU_ID/SEU_TOKEN
DISCORD_PING_CONTENT=@here
```

Regras padrão já vêm configuradas (`0.85:once`, `0.87:5m:ping`). Para customizar:

```env
ALERT_TIERS=0.85:once,0.87:5m:ping
```

### 3. Rodar

```bash
node src/index.js
```

Teste único (sem loop):

```bash
npm run check
```

## Deploy na VPS (systemd)

```bash
sudo apt update && sudo apt install -y nodejs git
sudo useradd -r -s /usr/sbin/nologin plrbot || true
sudo mkdir -p /opt/plr-price-alert
sudo chown plrbot:plrbot /opt/plr-price-alert

cd /opt/plr-price-alert
sudo -u plrbot cp .env.example .env
sudo nano .env

sudo cp deploy/plr-price-alert.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now plr-price-alert
journalctl -u plr-price-alert -f
```

## Variáveis de ambiente

| Variável | Default | Descrição |
|----------|---------|-----------|
| `DISCORD_WEBHOOK_URL` | — | Obrigatório. URL do webhook |
| `ALERT_TIERS` | `0.85:once,0.87:5m:ping` | Regras: `preço:once` ou `preço:Nm:ping` |
| `DISCORD_PING_CONTENT` | `@here` | Menção nos tiers com `:ping` |
| `CHECK_INTERVAL_SEC` | `30` | Intervalo entre consultas |
| `SEND_STARTUP_PING` | `true` | Manda embed ao iniciar |

## Windows (PowerShell)

No PowerShell, `curl` é alias de `Invoke-WebRequest`. Use `curl.exe` ou rode o bot:

```powershell
cd C:\Users\notmele\plr-price-alert
copy .env.example .env
node src/index.js
```
