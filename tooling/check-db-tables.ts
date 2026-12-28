import { readdirSync, readFileSync } from "node:fs";

const bad = readdirSync("modules", { recursive: true, encoding: "utf8" })
  .filter((f) => /(^|\/)database\/.*\.ts$/.test(f))
  .filter((f) => /\bsqliteTable\b/.test(readFileSync(`modules/${f}`, "utf8")));

if (bad.length) {
  console.error(`sqliteTable の直接使用は禁止。defineTable を使うこと: ${bad.join(", ")}`);
  process.exit(1);
}
