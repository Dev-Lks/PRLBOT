import { config } from "./config.js";
import { fetchPair, evaluateAlert, createAlertState } from "./alert.js";
import { syncBursts, stopAllBursts } from "./burst.js";
import { buildEmbed, sendWebhook } from "./discord.js";

const alertState = createAlertState();
const runOnce = process.argv.includes("--once");

function log(...args) {
  console.log(new Date().toISOString(), ...args);
}

async function checkPrice() {
  const pair = await fetchPair();
  log(
    `PLR=$${pair.priceUsd.toFixed(4)} liq=${pair.liquidity?.usd ?? "?"} vol24=${pair.volume?.h24 ?? "?"}`
  );

  syncBursts(pair, alertState);

  const triggers = evaluateAlert(pair, alertState);

  for (const trigger of triggers) {
    const embed = buildEmbed({ pair, trigger });
    await sendWebhook(config.discordWebhookUrl, embed, {
      ping: trigger.ping,
      pingContent: trigger.pingContent,
    });
    log(`alert sent: ${trigger.id} @ $${pair.priceUsd}${trigger.ping ? " (ping)" : ""}`);
  }

  return pair;
}

async function sendStartupPing(pair) {
  const embed = buildEmbed({
    pair,
    trigger: { kind: "startup", label: "Monitor ativo", color: 0x6366f1 },
    isStartup: true,
  });
  await sendWebhook(config.discordWebhookUrl, embed);
  log("startup ping sent");
}

async function main() {
  log("plr-price-alert starting");
  for (const tier of config.alerts) {
    let detail;
    if (tier.mode === "once") detail = "once";
    else if (tier.mode === "burst")
      detail = `@${tier.pingContent ?? "ping"} every ${tier.intervalMs / 1000}s × ${tier.durationMs / 1000}s`;
    else detail = `every ${tier.cooldownMs / 60000}m${tier.ping ? " + ping" : ""}`;
    log(`  ≥ $${tier.price.toFixed(2)} → ${detail}`);
  }
  log(`poll every ${config.checkIntervalMs / 1000}s`);

  let pair;
  try {
    pair = await fetchPair();
  } catch (err) {
    log("initial fetch failed:", err.message);
    if (runOnce) process.exit(1);
  }

  if (pair && config.sendStartupPing && !runOnce) {
    try {
      await sendStartupPing(pair);
    } catch (err) {
      log("startup ping failed:", err.message);
    }
  }

  try {
    await checkPrice();
  } catch (err) {
    log("check failed:", err.message);
    if (runOnce) process.exit(1);
  }

  if (runOnce) return;

  setInterval(async () => {
    try {
      await checkPrice();
    } catch (err) {
      log("poll error:", err.message);
    }
  }, config.checkIntervalMs);
}

process.on("SIGINT", () => {
  stopAllBursts(alertState);
  process.exit(0);
});

main().catch((err) => {
  console.error(err);
  stopAllBursts(alertState);
  process.exit(1);
});
