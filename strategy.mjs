// Arus Tenang Crypto: calm trend book over ten Hyperliquid perps.
// Score blends a 6h/24h EMA gap with 1d/3d momentum, both scaled by
// realised daily volatility, so a loud coin must move further to earn size.
export const COINS = [
  { base: "BTC", slug: "btc", minQty: 0.00001 },
  { base: "ETH", slug: "eth", minQty: 0.0001 },
  { base: "SOL", slug: "sol", minQty: 0.01 },
  { base: "XRP", slug: "xrp", minQty: 1 },
  { base: "DOGE", slug: "doge", minQty: 1 },
  { base: "HYPE", slug: "hype", minQty: 0.01 },
  { base: "NEAR", slug: "near", minQty: 0.1 },
  { base: "ZEC", slug: "zec", minQty: 0.01 },
  { base: "AAVE", slug: "aave", minQty: 0.01 },
  { base: "UNI", slug: "uni", minQty: 0.1 },
];

export const PER_COIN_CAP = 0.10;
export const GROSS_CAP = 0.55;
export const SCORE_DEADBAND = 0.18;
export const REBALANCE_BAND = 0.01;

export function symbolOf(coin) {
  return `${coin.base}-PERP.HYPERLIQUID`;
}

export function ema(values, span) {
  const k = 2 / (span + 1);
  let out = values[0];
  for (let i = 1; i < values.length; i++) out += k * (values[i] - out);
  return out;
}

export function dailyVol(closes) {
  // closes are 15-minute points; 4-step returns are hourly, 24 make a day.
  const rets = [];
  for (let i = 4; i < closes.length; i++) {
    if (closes[i - 4] > 0) rets.push(Math.log(closes[i] / closes[i - 4]));
  }
  if (rets.length < 24) return 0.03;
  const tail = rets.slice(-168);
  const mean = tail.reduce((a, b) => a + b, 0) / tail.length;
  const variance = tail.reduce((a, b) => a + (b - mean) ** 2, 0) / tail.length;
  return Math.max(0.004, Math.sqrt(variance) * Math.sqrt(24));
}

export function scoreCoin(closes) {
  if (!Array.isArray(closes) || closes.length < 300) return null;
  const last = closes[closes.length - 1];
  if (!(last > 0)) return null;
  const vol = dailyVol(closes);
  const gap = (ema(closes, 24) - ema(closes, 96)) / last;
  const mom1d = last / closes[closes.length - 97] - 1;
  const mom3d = last / closes[closes.length - 289] - 1;
  const trendPart = Math.tanh(gap / (0.35 * vol));
  const momentumPart = Math.tanh((0.6 * mom1d + 0.4 * mom3d) / (1.4 * vol));
  return { score: 0.55 * trendPart + 0.45 * momentumPart, vol, price: last };
}

export function brakeScale(equity, peak) {
  if (!(peak > 0) || !(equity > 0)) return 1;
  const drawdown = 1 - equity / peak;
  if (drawdown >= 0.03) return 0;
  if (drawdown >= 0.015) return 0.5;
  return 1;
}

export function targetWeights(scored, equity, peak) {
  const scale = brakeScale(equity, peak);
  const weights = new Map();
  let gross = 0;
  for (const row of scored) {
    let weight = 0;
    if (row && Math.abs(row.score) >= SCORE_DEADBAND) {
      const volAdjust = Math.min(1.4, Math.max(0.4, 0.03 / row.vol));
      weight = row.score * PER_COIN_CAP * volAdjust;
      weight = Math.max(-PER_COIN_CAP, Math.min(PER_COIN_CAP, weight));
    }
    weights.set(row.base, weight * scale);
    gross += Math.abs(weight * scale);
  }
  if (gross > GROSS_CAP) {
    const shrink = GROSS_CAP / gross;
    for (const [base, weight] of weights) weights.set(base, weight * shrink);
  }
  return weights;
}
