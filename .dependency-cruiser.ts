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
        { path: `^src/modules/([^/]+/features/[^/]+)/server/${role}\\.ts$` },
        { path: `^src/modules/$1/server/(?:${serverRoles.slice(index + 1).join("|")})\\.ts$` },
      ),
    );

const config: IConfiguration = {
  forbidden: [
    rule(
      "module-public-entry-only",
      "A module is imported by another module only through server.ts or client.ts.",
      { path: "^src/modules/([^/]+)/" },
      {
        path: "^src/modules/(?!$1/)[^/]+/",
        pathNot: "^src/modules/[^/]+/(?:server|client)\\.ts$",
      },
    ),
    rule(
      "feature-isolation",
      "A feature cannot import another feature of the same module.",
      { path: "^src/modules/([^/]+)/features/([^/]+)/" },
      { path: "^src/modules/$1/features/(?!$2/)" },
    ),
    rule(
      "domain-is-pure",
      "domain.ts and contract.ts cannot import features, database, client or server.",
      { path: "^src/modules/([^/]+)/(?:domain|features/[^/]+/contract)\\.ts$" },
      { path: "^src/modules/$1/(?:features/|database/|client\\.ts$|server\\.ts$)" },
    ),
    rule(
      "client-no-server",
      "client code cannot import server code.",
      { path: "^src/modules/[^/]+/features/[^/]+/client/", pathNot: "/client/api\\.ts$" },
      { path: "/server/|^src/modules/[^/]+/(?:database/|server\\.ts$)" },
    ),
    rule(
      "server-no-client",
      "server code cannot import client code.",
      { path: "^src/modules/[^/]+/features/[^/]+/server/" },
      { path: "/client/|^src/modules/[^/]+/(?:client)\\.ts$" },
    ),
    rule(
      "modules-no-apps",
      "modules cannot import apps. Only client/api.ts (AppType) and tests may.",
      { path: "^src/modules/", pathNot: "(?:/client/api\\.ts$|/tests/)" },
      { path: "^src/apps/" },
    ),
    rule(
      "platform-no-business",
      "platform has no business code: it cannot import modules or apps.",
      { path: "^src/platform/" },
      { path: "^src/(?:modules|apps)/" },
    ),
    rule(
      "contracts-standalone",
      "packages/contracts cannot import modules, platform or apps.",
      { path: "^src/packages/" },
      { path: "^src/(?:modules|platform|apps)/" },
    ),
    rule(
      "tables-owned-by-module",
      "database tables are imported only by their module and src/db/schema.ts.",
      { path: "^src/", pathNot: "^src/(?:modules/|db/schema\\.ts$)" },
      { path: "^src/modules/[^/]+/database/" },
    ),
    rule(
      "screens-use-client-entry",
      "pages and apps/web import modules only through client.ts.",
      { path: "^src/(?:pages|apps/web)/" },
      { path: "^src/modules/", pathNot: "^src/modules/[^/]+/(?:client)\\.ts$" },
    ),
    rule(
      "entries-use-server-entry",
      "routes, queues and apps/api import modules only through server.ts.",
      { path: "^src/(?:routes|queues|apps/api)/" },
      { path: "^src/modules/", pathNot: "^src/modules/[^/]+/server\\.ts$" },
    ),
    rule(
      "logic-no-ui",
      "Only components (.tsx) and module client.ts entry points may import UI, so pure logic stays renderer free.",
      { path: "^src/", pathNot: "(?:\\.tsx|^src/modules/[^/]+/client\\.ts)$" },
      { path: "\\.tsx$" },
    ),
    rule(
      "no-runtime-cycles",
      "Runtime imports may not form a cycle. Type-only RPC edges do not count.",
      { path: "^src/" },
      {
        circular: true,
        dependencyTypesNot: ["type-only"],
        viaOnly: { dependencyTypesNot: ["type-only"] },
      },
    ),
    ...serverOrder(),
  ],
  options: {
    includeOnly: "^src/",
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.depcruise.json" },
  },
};

export default config;
