import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dir = join(import.meta.dir, "../../platform/database/migrations");

const migrate = (db: Database) =>
  readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => readFileSync(join(dir, f), "utf8"))
    .flatMap((s) => s.split("--> statement-breakpoint"))
    .forEach((s) => db.run(s));

const insert = (db: Database, kind: string, status: string) =>
  db.run(
    "INSERT INTO jobs (id, kind, status, recipe_snapshot, input) VALUES (?, ?, ?, '{}', '{}')",
    [crypto.randomUUID(), kind, status],
  );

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

test("jobs は workflow snapshot と input を保存し attempts は 0 で始まる", () => {
  const db = new Database(":memory:");
  migrate(db);
  db.run("INSERT INTO jobs (id, kind, status, recipe_snapshot, input) VALUES (?, ?, ?, ?, ?)", [
    "job-1",
    "imagine",
    "pending",
    '{"workflow":1}',
    '{"seed":2}',
  ]);
  expect(
    db.query("SELECT recipe_snapshot, input, attempts FROM jobs WHERE id = 'job-1'").get(),
  ).toEqual({ recipe_snapshot: '{"workflow":1}', input: '{"seed":2}', attempts: 0 });
});

const insertRecipe = (db: Database, validation: unknown) =>
  db.run("INSERT INTO recipes (id, name, body, validation) VALUES (?, ?, ?, ?)", [
    crypto.randomUUID(),
    crypto.randomUUID(),
    "{}",
    validation as number,
  ]);

test("recipes.validation は 0 と 1 を受理する", () => {
  const db = new Database(":memory:");
  migrate(db);
  expect(() => insertRecipe(db, 0)).not.toThrow();
  expect(() => insertRecipe(db, 1)).not.toThrow();
});

test("recipes.validation は 0 と 1 以外を拒否する", () => {
  const db = new Database(":memory:");
  migrate(db);
  expect(() => insertRecipe(db, 2)).toThrow(/CHECK/);
  expect(() => insertRecipe(db, "ok")).toThrow(/CHECK/);
});

test("recipes.validation を省略した行は 1 になる", () => {
  const db = new Database(":memory:");
  migrate(db);
  db.run("INSERT INTO recipes (id, name, body) VALUES ('i', 'n', '{}')");
  expect(db.query("SELECT validation FROM recipes").get()).toEqual({ validation: 1 });
});
