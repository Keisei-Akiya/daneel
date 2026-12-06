import { readdirSync, readFileSync } from "node:fs";

const dir = "src/db";
const bad = readdirSync(dir)
  .filter((f) => f.endsWith(".ts") && f !== "columns.ts")
  .filter((f) => /\bsqliteTable\b/.test(readFileSync(`${dir}/${f}`, "utf8")));

if (bad.length) {
  console.error(`sqliteTable の直接使用は禁止。defineTable を使うこと: ${bad.join(", ")}`);
  process.exit(1);
}
