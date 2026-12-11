import type { IConfiguration, IRegularForbiddenRuleType } from "dependency-cruiser";

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const layerRanks: Record<string, string[][]> = {
  frontend: [["cores/"], ["clients.ts"], ["services/"], ["primitives/"], ["ui/"]],
  api: [["cores/"], ["repositories.ts", "clients.ts"], ["services/"], ["routes.ts"]],
};

const layerPattern = (layer: string): string =>
  layer.endsWith("/") ? escapeRegExp(layer) : `${escapeRegExp(layer)}$`;

const layerAlternation = (layers: string[]): string =>
  `(?:${layers.map(layerPattern).join("|")})`;

const layerName = (layer: string): string => layer.replace(/(?:\.ts|\/)$/, "");

const layerRulesOf = ([context, ranks]: [string, string[][]]): IRegularForbiddenRuleType[] =>
  ranks.slice(0, -1).map((layers, index) => {
    const upper = ranks.slice(index + 1).flat();
    return {
      name: `${context}-${layers.map(layerName).join("+")}-no-upward-import`,
      severity: "error",
      comment: `${layers.map(layerName).join(", ")} cannot import ${upper.map(layerName).join(", ")} in its own domain.`,
      from: { path: `^src/${context}/domains/([^/]+)/${layerAlternation(layers)}` },
      to: { path: `^src/${context}/domains/$1/${layerAlternation(upper)}` },
    };
  });

const config: IConfiguration = {
  forbidden: Object.entries(layerRanks).flatMap(layerRulesOf),
  options: {
    includeOnly: "^src/",
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.depcruise.json" },
  },
};

export default config;
