import { mkdirSync, rmSync, writeFileSync } from "node:fs";

const id = process.pid;
const dirs = {
  modules: `modules/.workers-compat-test-${id}`,
  apps: `apps/web/.workers-compat-test-${id}`,
  platform: `platform/.workers-compat-test-${id}`,
  packages: `packages/.workers-compat-test-${id}`,
};
const toolingFile = `.workers-compat-test-${id}.ts`;
const defaultFixture = `platform/workers-compat-default-test-${id}.ts`;

type Dir = keyof typeof dirs;
type Lint = { ok: boolean; output: string };

const lint = (...args: string[]): Lint => {
  const r = Bun.spawnSync(["node_modules/.bin/oxlint", ...args], {
    stdout: "pipe",
    stderr: "pipe",
  });
  return { ok: r.exitCode === 0, output: `${r.stdout}${r.stderr}` };
};

const fail = (message: string, output: string): never => {
  console.error(`FAIL: ${message}`);
  console.error(output);
  throw new Error(message);
};

const rejects = (label: string, dir: Dir, rule: string, source: string): void => {
  const file = `${dirs[dir]}/fixture.ts`;
  writeFileSync(file, `${source}\n`);
  const r = lint(file);
  if (r.ok) fail(`${label} unexpectedly passed`, r.output);
  if (!r.output.includes(rule))
    fail(`${label} failed without expected ${rule} diagnostic`, r.output);
  console.log(`PASS: ${label} rejected by ${rule}`);
};

const accepts = (label: string, file: string, source: string): void => {
  writeFileSync(file, `${source}\n`);
  const r = lint(file);
  if (!r.ok) fail(`${label} unexpectedly failed`, r.output);
  console.log(`PASS: ${label} allowed`);
};

const cleanup = (): void => {
  Object.values(dirs).forEach((d) => rmSync(d, { recursive: true, force: true }));
  rmSync(toolingFile, { force: true });
  rmSync(defaultFixture, { force: true });
};

const run = (): void => {
  Object.values(dirs).forEach((d) => mkdirSync(d, { recursive: true }));

  rejects("node:fs import", "modules", "no-restricted-imports", 'import "node:fs";');
  rejects("bare fs subpath import", "apps", "no-restricted-imports", 'import "fs/promises";');
  rejects(
    "child_process import",
    "platform",
    "no-restricted-imports",
    'import "node:child_process";',
  );
  rejects(
    "literal dynamic Node import",
    "packages",
    "no-restricted-imports",
    'void import("node:fs/promises");',
  );
  rejects("Bun module import", "modules", "no-restricted-imports", 'import "bun:test";');
  rejects("Bun global", "modules", "no-restricted-globals", 'Bun.file("x");');
  rejects("Node process global", "platform", "no-restricted-globals", "process.cwd();");
  rejects("Node Buffer global", "packages", "no-restricted-globals", 'Buffer.from("x");');

  rejects("fetch in platform", "platform", "no-restricted-globals", 'void fetch("/x");');
  rejects("fetch in modules", "modules", "no-restricted-globals", 'void fetch("/x");');
  accepts(
    "Web Crypto, console, and URL APIs",
    `${dirs.modules}/positive.ts`,
    'void crypto.subtle; console.log(new URL("https://example.test"));',
  );
  accepts(
    "Node-based Vite tooling outside source scope",
    toolingFile,
    'import "node:fs"; process.cwd();',
  );

  writeFileSync(defaultFixture, 'import "node:fs";\n');
  const d = lint();
  if (d.ok) fail("default lint unexpectedly passed visible source fixture", d.output);
  if (
    !d.output.includes(`workers-compat-default-test-${id}.ts`) ||
    !d.output.includes("no-restricted-imports")
  ) {
    fail("default lint did not report the visible source fixture", d.output);
  }
  console.log("PASS: default lint catches non-hidden source files");
  console.log("All Workers compatibility lint fixtures passed.");
};

try {
  run();
} finally {
  cleanup();
}
