import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dir = join(import.meta.dir, "../../../src/db/migrations");

const migrate = (db: Database) =>
  readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => readFileSync(join(dir, f), "utf8"))
    .flatMap((s) => s.split("--> statement-breakpoint"))
    .forEach((s) => db.run(s));

const insert = (db: Database, kind: string, status: string) =>
  db.run("INSERT INTO jobs (id, kind, status) VALUES (?, ?, ?)", [
    crypto.randomUUID(),
    kind,
    status,
  ]);

test("定義域内の kind / status は受理される", () => {
  const db = new Database(":memory:");
  migrate(db);
  expect(() => insert(db, "reply", "pending")).not.toThrow();
  expect(() => insert(db, "imagine", "failed")).not.toThrow();
});

test("定義域外の kind は拒否される", () => {
  const db = new Database(":memory:");
  migrate(db);
  expect(() => insert(db, "x", "pending")).toThrow(/CHECK/);
});

test("定義域外の status は拒否される", () => {
  const db = new Database(":memory:");
  migrate(db);
  expect(() => insert(db, "reply", "x")).toThrow(/CHECK/);
});
