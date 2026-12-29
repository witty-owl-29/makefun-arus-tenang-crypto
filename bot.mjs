// Live paper runner for Arus Tenang Crypto on predicted.gg.
// One invocation = one rebalance pass. Every race order is tagged
// mf1.<commit8>.<n> with a persistent counter, so the tagged ratio gate
// holds even across restarts. Paper only: no deposit, no real wallet.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { COINS, REBALANCE_BAND, scoreCoin, symbolOf, targetWeights } from "./strategy.mjs";

const API = "https://api.predicted.gg";
const KEY = process.env.PREDICTED_API_KEY || "";
const COMMIT8 = process.env.COMMIT8 || "";
const STATE_FILE = process.env.STATE_FILE || "./bot-state.json";
const DRY_RUN = process.env.DRY_RUN === "1";
const RACE_END = Date.parse("2027-01-04T21:54:00Z");
const FLATTEN_AT = RACE_END - 2 * 60 * 60 * 1000;

if (!KEY) throw new Error("PREDICTED_API_KEY is required");
if (!DRY_RUN && !/^[0-9a-f]{8}$/.test(COMMIT8)) {
  throw new Error("COMMIT8 must be the first 8 hex chars of the submitted commit");
}

async function call(path, options = {}) {
  const res = await fetch(API + path, {
    ...options,
    headers: {
      Authorization: `Bearer ${KEY}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = { raw: text }; }
  if (!res.ok) throw new Error(`${options.method || "GET"} ${path} -> ${res.status} ${text.slice(0, 240)}`);
  return body;
}

function loadState() {
  if (existsSync(STATE_FILE)) {
    try { return JSON.parse(readFileSync(STATE_FILE, "utf8")); } catch { /* fall through */ }
  }
  return { counter: 0, peak: 0 };
}

function saveState(state) {
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + "\n");
}

async function closesFor(coin) {
  const data = await call(`/v1/assets/crypto/${coin.slug}/prices?window=7d`);
  const points = Array.isArray(data.points) ? data.points : [];
  return points.map((p) => Number(p.price)).filter((v) => v > 0);
}

function roundQty(qty, minQty) {
  const steps = Math.floor(Math.abs(qty) / minQty);
  const decimals = Math.max(0, Math.ceil(-Math.log10(minQty)));
  return Number((steps * minQty).toFixed(decimals));
}

async function main() {
  const state = loadState();
  const account = await call("/v1/account");
  const equity = Number(account.equity);
  if (!(equity > 0)) throw new Error("account equity unreadable");
  state.peak = Math.max(state.peak || 0, equity);

  const positions = await call("/v1/positions");
  const held = new Map();
  for (const pos of positions.items || []) {
    const qty = Number(pos.qty ?? pos.quantity ?? 0);
    const mark = Number(pos.mark_price ?? pos.avg_cost ?? 0);
    if (qty !== 0 && mark > 0) held.set(pos.symbol, { qty, value: qty * mark, mark });
  }

  const flatten = Date.now() >= FLATTEN_AT;
  const scored = [];
  for (const coin of COINS) {
    const closes = await closesFor(coin);
    const result = scoreCoin(closes);
    scored.push(result ? { base: coin.base, ...result } : { base: coin.base, score: 0, vol: 0.03, price: closes.at(-1) || 0 });
  }
  const weights = flatten
    ? new Map(COINS.map((c) => [c.base, 0]))
    : targetWeights(scored, equity, state.peak);

  console.log(`equity ${equity.toFixed(2)} peak ${state.peak.toFixed(2)} flatten ${flatten} dry ${DRY_RUN}`);
  let sent = 0;
  for (const coin of COINS) {
    const symbol = symbolOf(coin);
    const row = scored.find((r) => r.base === coin.base);
    const price = row.price || held.get(symbol)?.mark || 0;
    if (!(price > 0)) { console.log(`${coin.base} no price, skip`); continue; }
    const targetValue = (weights.get(coin.base) || 0) * equity;
    const currentValue = held.get(symbol)?.value || 0;
    const delta = targetValue - currentValue;
    console.log(`${coin.base} score ${row.score.toFixed(3)} vol ${(row.vol * 100).toFixed(2)}% target ${(targetValue / equity * 100).toFixed(2)}% held ${(currentValue / equity * 100).toFixed(2)}%`);
    if (Math.abs(delta) < REBALANCE_BAND * equity && !flatten) continue;
    if (flatten && Math.abs(currentValue) < 1) continue;
    const qty = roundQty(delta / price, coin.minQty);
    if (qty <= 0) continue;
    const side = delta > 0 ? "buy" : "sell";
    if (DRY_RUN) { console.log(`  dry ${side} ${qty} ${symbol}`); continue; }
    state.counter += 1;
    const order = {
      client_order_id: `mf1.${COMMIT8}.${state.counter}`,
      symbol,
      asset_class: "crypto",
      side,
      type: "market",
      time_in_force: "day",
      qty: String(qty),
    };
    saveState(state);
    const accepted = await call("/v1/orders", { method: "POST", body: JSON.stringify(order) });
    sent += 1;
    const o = accepted.order || accepted;
    console.log(`  ${order.client_order_id} ${side} ${qty} ${symbol} -> ${o.status || "accepted"} filled ${o.filled_qty ?? "?"}`);
  }
  saveState(state);
  console.log(`done sent ${sent} counter ${state.counter}`);
}

main().catch((err) => { console.error(err.message); process.exit(1); });
