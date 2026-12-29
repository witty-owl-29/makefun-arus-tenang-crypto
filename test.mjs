// Offline checks for the strategy maths: no network, no orders.
import assert from "node:assert/strict";
import { COINS, GROSS_CAP, PER_COIN_CAP, brakeScale, dailyVol, ema, scoreCoin, symbolOf, targetWeights } from "./strategy.mjs";

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`ok ${name}`);
}

check("ten perp symbols", () => {
  assert.equal(COINS.length, 10);
  assert.equal(symbolOf(COINS[0]), "BTC-PERP.HYPERLIQUID");
});

check("ema of a flat series is the level", () => {
  assert.equal(ema([5, 5, 5, 5], 3), 5);
});

check("steady climb scores positive, steady fall negative", () => {
  const up = Array.from({ length: 400 }, (_, i) => 100 * Math.exp(i * 0.0006));
  const down = Array.from({ length: 400 }, (_, i) => 100 * Math.exp(-i * 0.0006));
  assert.ok(scoreCoin(up).score > 0.3);
  assert.ok(scoreCoin(down).score < -0.3);
});

check("flat series stays inside the deadband", () => {
  const flat = Array.from({ length: 400 }, () => 100);
  assert.ok(Math.abs(scoreCoin(flat).score) < 0.18);
});

check("short history is rejected", () => {
  assert.equal(scoreCoin([1, 2, 3]), null);
});

check("volatility is positive and floored", () => {
  const noisy = Array.from({ length: 400 }, (_, i) => 100 + Math.sin(i) * 3);
  assert.ok(dailyVol(noisy) > 0.004);
});

check("drawdown brake halves then halts", () => {
  assert.equal(brakeScale(100000, 100000), 1);
  assert.equal(brakeScale(98400, 100000), 0.5);
  assert.equal(brakeScale(96900, 100000), 0);
});

check("weights respect per-coin and gross caps", () => {
  const scored = COINS.map((c) => ({ base: c.base, score: 1, vol: 0.01, price: 100 }));
  const weights = targetWeights(scored, 100000, 100000);
  let gross = 0;
  for (const w of weights.values()) {
    assert.ok(Math.abs(w) <= PER_COIN_CAP + 1e-9);
    gross += Math.abs(w);
  }
  assert.ok(gross <= GROSS_CAP + 1e-9);
});

check("brake zero flattens every weight", () => {
  const scored = COINS.map((c) => ({ base: c.base, score: 0.9, vol: 0.03, price: 100 }));
  const weights = targetWeights(scored, 96000, 100000);
  for (const w of weights.values()) assert.equal(w, 0);
});

console.log(`${passed} checks passed`);
