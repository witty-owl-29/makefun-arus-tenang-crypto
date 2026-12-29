// Grader entrypoint: validate the committed bind file and copy it to
// /output/PREDICTED.json. The output directory itself is a mount in the
// grader, so it is never removed; only the known child file is written.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "PREDICTED.json");
const outDir = process.env.OUTPUT_DIR || "/output";
const target = join(outDir, "PREDICTED.json");

if (!existsSync(source)) throw new Error("PREDICTED.json missing at repository root");
const raw = readFileSync(source, "utf8");
if (Buffer.byteLength(raw, "utf8") > 16384) throw new Error("PREDICTED.json over 16384 bytes");
const parsed = JSON.parse(raw);
if (!parsed.handle || !parsed.order || !parsed.receipt?.signature) {
  throw new Error("PREDICTED.json must hold handle, order and signed receipt");
}
const nonce = parsed.order.client_order_id || "";
if (!/^mf1:[a-z2-7]{40}$/.test(nonce)) throw new Error("bind nonce malformed");

mkdirSync(outDir, { recursive: true });
copyFileSync(source, target);
console.log(`copied PREDICTED.json for ${parsed.handle} to ${target}`);
