import type { IConfiguration, IRegularForbiddenRuleType } from "dependency-cruiser";

const rule = (
  name: string,
  comment: string,
  from: IRegularForbiddenRuleType["from"],
  to: IRegularForbiddenRuleType["to"],
): IRegularForbiddenRuleType => ({ name, severity: "error", comment, from, to });

const serverRoles = ["rules", "persistence", "handler", "route"] as const;
const serverOrder = (): IRegularForbiddenRuleType[] =>
  serverRoles
    .slice(0, -1)
    .map((role, index) =>
      rule(
        `server-${role}-no-upward-import`,
        `${role}.ts cannot import ${serverRoles.slice(index + 1).join(", ")} in its feature.`,
        { path: `^modules/([^/]+/features/[^/]+)/server/${role}\\.ts$` },
        { path: `^modules/$1/server/(?:${serverRoles.slice(index + 1).join("|")})\\.ts$` },
      ),
    );

const config: IConfiguration = {
  forbidden: [
    rule(
      "module-public-entry-only",
      "A module is imported by another module only through server.ts or client.ts.",
      { path: "^modules/([^/]+)/" },
      {
        path: "^modules/(?!$1/)[^/]+/",
        pathNot: "^modules/[^/]+/(?:server|client)\\.ts$",
      },
    ),
    rule(
      "feature-isolation",
      "A feature cannot import another feature of the same module.",
      { path: "^modules/([^/]+)/features/([^/]+)/" },
      { path: "^modules/$1/features/(?!$2/)" },
    ),
    rule(
      "domain-is-pure",
      "domain.ts and contract.ts cannot import features, database, client or server.",
      { path: "^modules/([^/]+)/(?:domain|features/[^/]+/contract)\\.ts$" },
      { path: "^modules/$1/(?:features/|database/|client\\.ts$|server\\.ts$)" },
    ),
    rule(
      "client-no-server",
      "client code cannot import server code.",
      { path: "^modules/[^/]+/features/[^/]+/client/", pathNot: "/client/api\\.ts$" },
      { path: "/server/|^modules/[^/]+/(?:database/|server\\.ts$)" },
    ),
    rule(
      "server-no-client",
      "server code cannot import client code.",
      { path: "^modules/[^/]+/features/[^/]+/server/" },
      { path: "/client/|^modules/[^/]+/(?:client)\\.ts$" },
    ),
    rule(
      "modules-no-apps",
      "modules cannot import apps. Only client/api.ts (AppType) and tests may.",
      { path: "^modules/", pathNot: "(?:/client/api\\.ts$|/tests/)" },
      { path: "^apps/" },
    ),
    rule(
      "platform-no-business",
      "platform has no business code: it cannot import modules or apps.",
      { path: "^platform/" },
      { path: "^(?:modules|apps)/" },
    ),
    rule(
      "contracts-standalone",
      "packages/contracts cannot import modules, platform or apps.",
      { path: "^packages/" },
      { path: "^(?:modules|platform|apps)/" },
    ),
    rule(
      "tables-owned-by-module",
      "database tables are imported only by their module and apps/api/schema.ts.",
      { pathNot: "^(?:modules/|apps/api/schema\\.ts$)" },
      { path: "^modules/[^/]+/database/" },
    ),
    rule(
      "screens-use-client-entry",
      "apps/web imports modules only through client.ts.",
      { path: "^apps/web/" },
      { path: "^modules/", pathNot: "^modules/[^/]+/(?:client)\\.ts$" },
    ),
    rule(
      "entries-use-server-entry",
      "apps/api imports modules only through server.ts.",
      { path: "^apps/api/", pathNot: "^apps/api/schema\\.ts$" },
      { path: "^modules/", pathNot: "^modules/[^/]+/server\\.ts$" },
    ),
    rule(
      "logic-no-ui",
      "Only components (.tsx) and module client.ts entry points may import UI, so pure logic stays renderer free.",
      { path: "^", pathNot: "(?:\\.tsx|^modules/[^/]+/client\\.ts)$" },
      { path: "\\.tsx$" },
    ),
    rule(
      "no-runtime-cycles",
      "Runtime imports may not form a cycle. Type-only RPC edges do not count.",
      {},
      {
        circular: true,
        dependencyTypesNot: ["type-only"],
        viaOnly: { dependencyTypesNot: ["type-only"] },
      },
    ),
    ...serverOrder(),
  ],
  options: {
    includeOnly: "^(?:apps/(?:api|web)|modules|platform|packages)/",
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.depcruise.json" },
  },
};

export default config;
