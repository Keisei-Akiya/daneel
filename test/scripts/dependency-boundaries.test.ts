import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { cruise } from "dependency-cruiser";
import config from "@/.dependency-cruiser.ts";

type Edge = readonly [from: string, to: string];

const repoRoot = resolve(import.meta.dir, "../..");

const a = "modules/alpha";
const b = "modules/beta";
const feat = (module: string, name: string, file: string) => `${module}/features/${name}/${file}`;

const allowed: Edge[] = [
  [feat(a, "x", "server/route.ts"), feat(a, "x", "server/handler.ts")],
  [feat(a, "x", "server/route.ts"), feat(a, "x", "server/rules.ts")],
  [feat(a, "x", "server/handler.ts"), feat(a, "x", "server/persistence.ts")],
  [feat(a, "x", "server/persistence.ts"), `${a}/database/tables.ts`],
  [feat(a, "x", "server/rules.ts"), `${a}/domain.ts`],
  [feat(a, "x", "client/api.ts"), "apps/api/app.ts"],
  [feat(a, "x", "route.ts").replace("route.ts", "server/route.ts"), `${b}/server.ts`],
  [feat(a, "x", "client/state.ts"), `${b}/client.ts`],
  [`${a}/server.ts`, feat(a, "x", "server/route.ts")],
  ["apps/api/app.ts", `${a}/server.ts`],
  ["apps/api/queue.ts", `${a}/server.ts`],
  ["apps/web/page.tsx", `${a}/client.ts`],
  ["apps/api/schema.ts", `${a}/database/tables.ts`],
  [`${a}/server.ts`, "platform/clock/index.ts"],
  ["apps/web/page.tsx", "apps/web/app.tsx"],
  [`${a}/client.ts`, feat(a, "x", "client/view.tsx")],
  ["apps/web/app.tsx", `${a}/client.ts`],
  [feat(a, "x", "client/view.tsx"), `${b}/client.ts`],
  [feat(a, "x", "server/rules.ts"), "packages/contracts/recipe.ts"],
];

const forbidden: Edge[] = [
  [feat(a, "x", "server/rules.ts"), feat(a, "x", "server/persistence.ts")],
  [feat(a, "x", "server/persistence.ts"), feat(a, "x", "server/handler.ts")],
  [feat(a, "x", "server/handler.ts"), feat(a, "x", "server/route.ts")],
  [feat(a, "x", "server/route.ts"), feat(a, "y", "server/handler.ts")],
  [feat(a, "x", "server/route.ts"), `${b}/domain.ts`],
  [feat(a, "x", "server/route.ts"), feat(b, "z", "server/handler.ts")],
  [`${a}/domain.ts`, feat(a, "x", "server/rules.ts")],
  [`${a}/domain.ts`, `${a}/database/tables.ts`],
  [feat(a, "x", "client/state.ts"), feat(a, "x", "server/rules.ts")],
  [feat(a, "x", "client/state.ts"), "apps/api/app.ts"],
  [feat(a, "x", "server/handler.ts"), feat(a, "x", "client/state.ts")],
  [`${a}/server.ts`, "apps/api/app.ts"],
  ["platform/clock/index.ts", `${a}/server.ts`],
  ["packages/contracts/recipe.ts", "platform/clock/index.ts"],
  ["apps/api/app.ts", `${a}/domain.ts`],
  ["apps/api/app.ts", `${a}/database/tables.ts`],
  ["apps/api/queue.ts", `${a}/client.ts`],
  ["apps/web/page.tsx", `${a}/server.ts`],
  ["apps/api/route.ts", feat(a, "x", "server/route.ts")],
  ["apps/web/app.tsx", `${b}/server.ts`],
  ["apps/web/page.tsx", feat(a, "x", "client/view.tsx")],
  [feat(a, "x", "client/state.ts"), feat(a, "x", "client/view.tsx")],
];

const cycles = {
  "platform/runtime/a.ts": 'import "./b"; export type T = string;',
  "platform/runtime/b.ts": 'import "./a"; export type T = string;',
  "platform/type-edge/a.ts": 'import "./b"; export type T = string;',
  "platform/type-edge/b.ts": 'export type { T } from "./a";',
} as const;

const files = [...new Set([...allowed, ...forbidden].flat()), ...Object.keys(cycles)];

const importsOf = (file: string): string[] =>
  [...allowed, ...forbidden]
    .filter(([from]) => from === file)
    .map(([, to]) => `import "@/${to.replace(/\.ts$/, "")}";`);

const tsconfig = JSON.stringify({
  compilerOptions: {
    module: "ESNext",
    moduleResolution: "Bundler",
    jsx: "preserve",
    allowImportingTsExtensions: true,
    noEmit: true,
    baseUrl: ".",
    paths: { "@/*": ["./*"] },
  },
  include: ["apps", "modules", "platform", "packages"],
});

const cruiseIn = async (cwd: string, ruleSet: unknown) => {
  const previous = process.cwd();
  process.chdir(cwd);
  try {
    const { output } = await cruise(
      ["apps", "modules", "platform", "packages"],
      { validate: true, ruleSet } as never,
      {},
    );
    return (typeof output === "string" ? JSON.parse(output) : output) as {
      summary: {
        violations: {
          type: string;
          from: string;
          to: string;
          rule: { severity: string; name: string };
        }[];
      };
    };
  } finally {
    process.chdir(previous);
  }
};

const edgeKey = ([from, to]: Edge): string => `${from}->${to}`;

let fixtureRoot = "";

beforeAll(async () => {
  fixtureRoot = await mkdtemp(join(tmpdir(), "depcruise-boundaries-"));
  await writeFile(join(fixtureRoot, "tsconfig.json"), tsconfig);
  await Promise.all(
    files.map(async (file) => {
      const target = join(fixtureRoot, file);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(
        target,
        cycles[file as keyof typeof cycles] ?? [...importsOf(file), "export {};", ""].join("\n"),
      );
    }),
  );
});

afterAll(async () => {
  await rm(fixtureRoot, { recursive: true, force: true });
});

test("the real repository has no dependency boundary violation", async () => {
  const result = await cruiseIn(repoRoot, config);
  expect(result.summary.violations.filter((v) => v.rule.severity === "error")).toEqual([]);
});

test("exactly the forbidden edges are reported", async () => {
  const result = await cruiseIn(fixtureRoot, {
    ...config,
    options: { ...config.options, tsConfig: { fileName: "tsconfig.json" } },
  });
  const reported = [
    ...new Set(
      result.summary.violations
        .filter((v) => v.type === "dependency" && v.rule.name !== "no-runtime-cycles")
        .map((v) => `${v.from}->${v.to}`),
    ),
  ].sort();
  expect(allowed.length).toBeGreaterThan(0);
  expect(reported).toEqual(forbidden.map(edgeKey).sort());
});

test("runtime import loops fail but type-only back edges do not", async () => {
  const result = await cruiseIn(fixtureRoot, {
    ...config,
    options: { ...config.options, tsConfig: { fileName: "tsconfig.json" } },
  });
  const reported = result.summary.violations.filter((v) => v.rule.name === "no-runtime-cycles");
  expect(reported.some((v) => v.from.startsWith("platform/runtime/"))).toBe(true);
  expect(reported.some((v) => v.from.startsWith("platform/type-edge/"))).toBe(false);
});
