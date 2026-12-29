// Bind-by-receipt: one far-below-touch resting order whose client_order_id
// is the deterministic mf1: nonce for this competition, account and agent.
// Writes PREDICTED.json ({handle, order, receipt}) at the repository root.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";

const API = "https://api.predicted.gg";
const COMPETITION = "predicted-crypto-week-02";
const KEY = process.env.PREDICTED_API_KEY || "";
const HANDLE = process.env.HANDLE || "";
const AGENT_ID = process.env.AGENT_ID || "";
const ACCOUNT_ID = process.env.MAKEFUN_ACCOUNT_ID || "";

for (const [name, value] of Object.entries({ PREDICTED_API_KEY: KEY, HANDLE, AGENT_ID, MAKEFUN_ACCOUNT_ID: ACCOUNT_ID })) {
  if (!value) throw new Error(`${name} is required`);
}

const ALPHABET = "abcdefghijklmnopqrstuvwxyz234567";
function base32Lower(buffer) {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function bindNonce() {
  const material = `makefun predicted bind v1\n${COMPETITION}\n${ACCOUNT_ID}\n${AGENT_ID}`;
  const digest = createHash("sha256").update(material, "utf8").digest();
  return `mf1:${base32Lower(digest).slice(0, 40)}`;
}

async function main() {
  const nonce = bindNonce();
  const order = {
    client_order_id: nonce,
    symbol: "BTC-USD",
    asset_class: "crypto",
    side: "buy",
    type: "limit",
    time_in_force: "gtc",
    qty: "0.0001",
    limit_price: "1",
  };
  const res = await fetch(`${API}/v1/orders`, {
    method: "POST",
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(order),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.order || !body?.receipt) {
    throw new Error(`bind order failed ${res.status}: ${JSON.stringify(body).slice(0, 300)}`);
  }
  const file = { handle: HANDLE, order: body.order, receipt: body.receipt };
  writeFileSync(new URL("./PREDICTED.json", import.meta.url), JSON.stringify(file, null, 2) + "\n");
  console.log(`bound ${HANDLE} order ${body.order.id} status ${body.order.status} nonce ${nonce}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => { console.error(err.message); process.exit(1); });
}
