import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const envPath = resolve(__dirname, "..", ".env");

function loadEnvFile() {
  if (!existsSync(envPath)) return;

  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;

    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnvFile();

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
}

function optionalNumber(name, fallback) {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const n = Number(raw);
  if (Number.isNaN(n)) throw new Error(`Invalid number for ${name}: ${raw}`);
  return n;
}

function optionalBool(name, fallback) {
  const raw = process.env[name]?.trim()?.toLowerCase();
  if (!raw) return fallback;
  return ["1", "true", "yes", "on"].includes(raw);
}

/** Ex: 0.85:once,0.87:5m:ping */
function parseAlertTiers(raw) {
  if (!raw?.trim()) {
    return [
      {
        id: "above-0.85",
        price: 0.85,
        mode: "once",
        ping: false,
        label: "PLR acima de $0.85",
        color: 0xf59e0b,
      },
      {
        id: "above-0.87",
        price: 0.87,
        mode: "repeat",
        cooldownMs: 5 * 60 * 1000,
        ping: true,
        label: "PLR acima de $0.87",
        color: 0xef4444,
      },
      {
        id: "above-0.90",
        price: 0.9,
        mode: "burst",
        intervalMs: 10 * 1000,
        durationMs: 60 * 1000,
        ping: true,
        pingContent: "@everyone",
        label: "PLR acima de $0.90",
        color: 0xdc2626,
      },
    ];
  }

  return raw.split(",").map((part, i) => {
    const [priceRaw, modeRaw, ...flags] = part.trim().split(":");
    const price = Number(priceRaw);
    if (Number.isNaN(price)) throw new Error(`Invalid tier price: ${priceRaw}`);

    const ping = flags.includes("ping");
    const pingContent = flags.includes("everyone")
      ? "@everyone"
      : flags.includes("here")
        ? "@here"
        : undefined;

    let mode;
    let cooldownMs = 0;
    let intervalMs = 0;
    let durationMs = 0;

    if (modeRaw === "once") {
      mode = "once";
    } else if (/^\d+m$/.test(modeRaw)) {
      mode = "repeat";
      cooldownMs = Number(modeRaw.slice(0, -1)) * 60 * 1000;
    } else if (/^\d+s\/\d+s$/.test(modeRaw)) {
      const [intervalPart, durationPart] = modeRaw.split("/");
      mode = "burst";
      intervalMs = Number(intervalPart.slice(0, -1)) * 1000;
      durationMs = Number(durationPart.slice(0, -1)) * 1000;
    } else {
      throw new Error(
        `Invalid tier mode: ${modeRaw} (use once, Nm, or Ns/Ms e.g. 10s/60s)`
      );
    }

    return {
      id: `tier-${i}-${price}`,
      price,
      mode,
      cooldownMs,
      intervalMs,
      durationMs,
      ping,
      pingContent,
      label: `PLR acima de $${price.toFixed(2)}`,
      color: mode === "burst" ? 0xdc2626 : ping ? 0xef4444 : 0xf59e0b,
    };
  });
}

export const config = {
  discordWebhookUrl: required("DISCORD_WEBHOOK_URL"),
  chain: process.env.CHAIN?.trim() || "ethereum",
  pairAddress:
    process.env.PAIR_ADDRESS?.trim() ||
    "0x89a67c6DEE35DB9815dA2fb9191F0998A8B37C39",
  alerts: parseAlertTiers(process.env.ALERT_TIERS),
  checkIntervalMs: optionalNumber("CHECK_INTERVAL_SEC", 30) * 1000,
  sendStartupPing: optionalBool("SEND_STARTUP_PING", true),
  discordPingContent: process.env.DISCORD_PING_CONTENT?.trim() || "@here",
};

export function getDexScreenerUrl() {
  return `https://api.dexscreener.com/latest/dex/pairs/${config.chain}/${config.pairAddress}`;
}
