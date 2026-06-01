import { config } from "./config.js";

function fmtUsd(value) {
  if (value == null || Number.isNaN(value)) return "—";
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(2)}K`;
  return `$${Number(value).toFixed(4)}`;
}

function fmtPct(value) {
  if (value == null || Number.isNaN(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${Number(value).toFixed(2)}%`;
}

function changeEmoji(value) {
  if (value == null) return "➖";
  if (value > 0) return "📈";
  if (value < 0) return "📉";
  return "➖";
}

export function buildEmbed({ pair, trigger, isStartup = false }) {
  const symbol = pair.baseToken?.symbol ?? "WPRL";
  const name = pair.baseToken?.name ?? "Wrapped Pearl";
  const quote = pair.quoteToken?.symbol ?? "USDC";
  const imageUrl = pair.info?.imageUrl;
  const now = new Date();

  const displaySymbol = "PLR";
  const title = isStartup
    ? `🟢 Monitor PLR ativo`
    : trigger.ping
      ? `🚨 ${displaySymbol} — ${trigger.label}`
      : `📈 ${displaySymbol} — ${trigger.label}`;

  const description = isStartup
    ? `Monitorando **PLR (WPRL)** · ≥ $0.85 1x · ≥ $0.87 @here/5min · ≥ $0.90 @everyone 6× em 1min.`
    : `**PLR** está em **${fmtUsd(pair.priceUsd)}** (${trigger.reason}).`;

  const fields = [
    {
      name: "💵 Preço",
      value: `**${fmtUsd(pair.priceUsd)}** / ${quote}`,
      inline: true,
    },
    {
      name: `${changeEmoji(pair.priceChange?.h24)} 24h`,
      value: fmtPct(pair.priceChange?.h24),
      inline: true,
    },
    {
      name: "⏱️ 1h",
      value: fmtPct(pair.priceChange?.h1),
      inline: true,
    },
    {
      name: "💧 Liquidez",
      value: fmtUsd(pair.liquidity?.usd),
      inline: true,
    },
    {
      name: "📊 Vol 24h",
      value: fmtUsd(pair.volume?.h24),
      inline: true,
    },
    {
      name: "🏦 Market Cap",
      value: fmtUsd(pair.marketCap ?? pair.fdv),
      inline: true,
    },
  ];

  if (!isStartup && pair.txns?.h24) {
    fields.push({
      name: "🔄 Trades 24h",
      value: `${pair.txns.h24.buys} buys · ${pair.txns.h24.sells} sells`,
      inline: false,
    });
  }

  const embed = {
    title,
    description,
    color: isStartup ? 0x6366f1 : trigger.color,
    fields,
    timestamp: now.toISOString(),
    footer: {
      text: `${pair.dexId?.toUpperCase() ?? "DEX"}${pair.labels?.length ? ` · ${pair.labels.join(", ")}` : ""} · plr-price-alert`,
    },
  };

  if (imageUrl) embed.thumbnail = { url: imageUrl };
  if (pair.url) embed.url = pair.url;

  return embed;
}

export async function sendWebhook(
  webhookUrl,
  embed,
  { ping = false, pingContent } = {}
) {
  const content =
    ping && (pingContent ?? config.discordPingContent)
      ? (pingContent ?? config.discordPingContent)
      : undefined;

  const res = await fetch(`${webhookUrl}?wait=true`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content, embeds: [embed] }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Discord webhook HTTP ${res.status}: ${body.slice(0, 200)}`);
  }
}
