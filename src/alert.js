import { config, getDexScreenerUrl } from "./config.js";

const API_URL = getDexScreenerUrl();

export async function fetchPair() {
  const res = await fetch(API_URL, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    throw new Error(`DexScreener HTTP ${res.status}`);
  }

  const data = await res.json();
  const pair = data.pair ?? data.pairs?.[0];

  if (!pair?.priceUsd) {
    throw new Error("Pair not found or missing price");
  }

  return {
    chainId: pair.chainId,
    dexId: pair.dexId,
    url: pair.url,
    pairAddress: pair.pairAddress,
    labels: pair.labels ?? [],
    baseToken: pair.baseToken,
    quoteToken: pair.quoteToken,
    priceUsd: Number(pair.priceUsd),
    priceNative: pair.priceNative,
    priceChange: pair.priceChange ?? {},
    volume: pair.volume ?? {},
    liquidity: pair.liquidity ?? {},
    txns: pair.txns ?? {},
    fdv: pair.fdv,
    marketCap: pair.marketCap,
    info: pair.info ?? {},
  };
}

/** @typedef {{ armed: Map<string, boolean>, lastFired: Map<string, number>, activeBursts: Map<string, unknown> }} AlertState */

export function createAlertState() {
  return {
    /** once / burst: true = pronto para disparar */
    armed: new Map(),
    /** repeat tiers: timestamp do último ping */
    lastFired: new Map(),
    /** burst tiers em andamento */
    activeBursts: new Map(),
  };
}

export function evaluateAlert(pair, state) {
  const price = pair.priceUsd;
  const triggers = [];

  for (const tier of config.alerts) {
    if (price < tier.price) {
      if (tier.mode === "once") {
        state.armed.set(tier.id, true);
      }
      continue;
    }

    if (tier.mode === "once") {
      const armed = state.armed.get(tier.id) ?? true;
      if (!armed) continue;

      triggers.push({
        ...tier,
        kind: tier.id,
        reason: `≥ $${tier.price.toFixed(2)} (alerta único)`,
      });
      state.armed.set(tier.id, false);
      continue;
    }

    if (tier.mode === "repeat") {
      const last = state.lastFired.get(tier.id) ?? 0;
      if (Date.now() - last < tier.cooldownMs) continue;

      triggers.push({
        ...tier,
        kind: tier.id,
        reason: `≥ $${tier.price.toFixed(2)} (a cada ${tier.cooldownMs / 60000} min)`,
      });
      state.lastFired.set(tier.id, Date.now());
    }
  }

  return triggers;
}
