import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { cruise } from "dependency-cruiser";
import config from "../../.dependency-cruiser.cjs";

type Edge = readonly [string, string];

const repoRoot = resolve(import.meta.dir, "../..");

const layerFiles: Record<string, Record<string, string>> = {
  api: {
    routes: "routes.ts",
    services: "services/s.ts",
    repositories: "repositories.ts",
    clients: "clients.ts",
    cores: "cores/c.ts",
  },
  frontend: {
    ui: "ui/u.ts",
    primitives: "primitives/p.ts",
    services: "services/s.ts",
    clients: "clients.ts",
    cores: "cores/c.ts",
  },
};

const sameDomain: Record<
  string,
  Record<"allowed" | "forbidden", Record<string, string[]>>
> = {
  api: {
    allowed: {
      routes: ["services", "repositories", "clients", "cores"],
      services: ["repositories", "clients", "cores"],
      repositories: ["clients", "cores"],
      clients: ["repositories", "cores"],
    },
    forbidden: {
      services: ["routes"],
      repositories: ["services", "routes"],
      clients: ["services", "routes"],
      cores: ["repositories", "clients", "services", "routes"],
    },
  },
  frontend: {
    allowed: {
      ui: ["primitives", "services", "clients", "cores"],
      primitives: ["services", "clients", "cores"],
      services: ["clients", "cores"],
      clients: ["cores"],
    },
    forbidden: {
      primitives: ["ui"],
      services: ["ui", "primitives"],
      clients: ["ui", "primitives", "services"],
      cores: ["ui", "primitives", "services", "clients"],
    },
  },
};

const pathOf = (context: string, domain: string, layer: string): string =>
  `${context}/domains/${domain}/${layerFiles[context][layer]}`;

const sameDomainEdges = (kind: "allowed" | "forbidden"): Edge[] =>
  Object.entries(sameDomain).flatMap(([context, rules]) =>
    Object.entries(rules[kind]).flatMap(([from, tos]) =>
      tos.map((to): Edge => [pathOf(context, "alpha", from), pathOf(context, "alpha", to)]),
    ),
  );

const crossDomainEdges: Edge[] = Object.entries(layerFiles).flatMap(([context, layers]) =>
  Object.keys(layers).flatMap((from) =>
    Object.keys(layers).map(
      (to): Edge => [pathOf(context, "alpha", from), pathOf(context, "beta", to)],
    ),
  ),
);

const allowedEdges = [...sameDomainEdges("allowed"), ...crossDomainEdges];
const forbiddenEdges = sameDomainEdges("forbidden");

const allFiles = [
  ...new Set(
    Object.entries(layerFiles).flatMap(([context, layers]) =>
      ["alpha", "beta"].flatMap((domain) =>
        Object.keys(layers).map((layer) => pathOf(context, domain, layer)),
      ),
    ),
  ),
];

const importsOf = (file: string): string[] =>
  [...allowedEdges, ...forbiddenEdges]
    .filter(([from]) => from === file)
    .map(([, to]) => `import "@/${to.replace(/\.ts$/, "")}";`);

const tsconfig = JSON.stringify({
  compilerOptions: {
    module: "ESNext",
    moduleResolution: "Bundler",
    allowImportingTsExtensions: true,
    noEmit: true,
    baseUrl: ".",
    paths: { "@/*": ["./src/*"] },
  },
  include: ["src"],
});

const cruiseIn = async (cwd: string, ruleSet: unknown) => {
  const previous = process.cwd();
  process.chdir(cwd);
  try {
    const { output } = await cruise(["src"], { validate: true, ruleSet } as never, {});
    return (typeof output === "string" ? JSON.parse(output) : output) as {
      summary: {
        violations: { type: string; from: string; to: string; rule: { severity: string } }[];
      };
    };
  } finally {
    process.chdir(previous);
  }
};

const edgeKey = ([from, to]: Edge): string => `src/${from}->src/${to}`;

let fixtureRoot = "";

beforeAll(async () => {
  fixtureRoot = await mkdtemp(join(tmpdir(), "depcruise-boundaries-"));
  await writeFile(join(fixtureRoot, "tsconfig.json"), tsconfig);
  await Promise.all(
    allFiles.map(async (file) => {
      const target = join(fixtureRoot, "src", file);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, [...importsOf(file), "export {};", ""].join("\n"));
    }),
  );
});

afterAll(async () => {
  await rm(fixtureRoot, { recursive: true, force: true });
});

test("the real repository has no dependency boundary violation", async () => {
  const result = await cruiseIn(repoRoot, config);
  expect(
    result.summary.violations.filter((v) => v.rule.severity === "error"),
  ).toEqual([]);
});

test("only upward imports inside the same domain are reported", async () => {
  const result = await cruiseIn(fixtureRoot, {
    ...config,
    options: { ...config.options, tsConfig: { fileName: "tsconfig.json" } },
  });
  const reported = result.summary.violations
    .filter((v) => v.type === "dependency")
    .map((v) => `${v.from}->${v.to}`)
    .sort();
  expect(allowedEdges.length).toBeGreaterThan(0);
  expect(reported).toEqual(forbiddenEdges.map(edgeKey).sort());
});
