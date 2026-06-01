import { config } from "./config.js";
import { fetchPair } from "./alert.js";
import { buildEmbed, sendWebhook } from "./discord.js";

/** @param {import("./alert.js").AlertState} state */
export function syncBursts(pair, state) {
  for (const tier of config.alerts) {
    if (tier.mode !== "burst") continue;

    if (pair.priceUsd < tier.price) {
      state.armed.set(tier.id, true);
      continue;
    }

    if (state.activeBursts.has(tier.id)) continue;

    const armed = state.armed.get(tier.id) ?? true;
    if (!armed) continue;

    state.armed.set(tier.id, false);
    startBurst(tier, state);
  }
}

/** @param {import("./alert.js").AlertState} state */
function startBurst(tier, state) {
  const startedAt = Date.now();
  let pings = 0;

  const session = {
    tier,
    startedAt,
    intervalId: null,
    timeoutId: null,
  };

  state.activeBursts.set(tier.id, session);
  logBurst(tier, "burst started");

  const sendBurstPing = async () => {
    try {
      const current = await fetchPair();
      const embed = buildEmbed({
        pair: current,
        trigger: {
          ...tier,
          reason: `≥ $${tier.price.toFixed(2)} · ping ${pings + 1} (${tier.intervalMs / 1000}s × ${tier.durationMs / 1000}s)`,
        },
      });
      await sendWebhook(config.discordWebhookUrl, embed, {
        ping: tier.ping,
        pingContent: tier.pingContent,
      });
      pings += 1;
      logBurst(tier, `ping ${pings} @ $${current.priceUsd.toFixed(4)}`);
    } catch (err) {
      logBurst(tier, `ping failed: ${err.message}`);
    }
  };

  void sendBurstPing();

  session.intervalId = setInterval(() => {
    if (Date.now() - startedAt >= tier.durationMs) return;
    void sendBurstPing();
  }, tier.intervalMs);

  session.timeoutId = setTimeout(() => {
    if (session.intervalId) clearInterval(session.intervalId);
    state.activeBursts.delete(tier.id);
    logBurst(tier, `burst ended (${pings} pings)`);
  }, tier.durationMs);
}

function logBurst(tier, msg) {
  console.log(new Date().toISOString(), `[burst ${tier.price}]`, msg);
}

export function stopAllBursts(state) {
  for (const session of state.activeBursts.values()) {
    if (session.intervalId) clearInterval(session.intervalId);
    if (session.timeoutId) clearTimeout(session.timeoutId);
  }
  state.activeBursts.clear();
}
