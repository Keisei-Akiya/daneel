const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const layerRanks = {
  frontend: [["cores/"], ["clients.ts"], ["services/"], ["primitives/"], ["ui/"]],
  api: [["cores/"], ["repositories.ts", "clients.ts"], ["services/"], ["routes.ts"]],
};

const layerPattern = (layer) =>
  layer.endsWith("/") ? escapeRegExp(layer) : `${escapeRegExp(layer)}$`;

const layerAlternation = (layers) => `(?:${layers.map(layerPattern).join("|")})`;

const layerName = (layer) => layer.replace(/(?:\.ts|\/)$/, "");

const layerRulesOf = ([context, ranks]) =>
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

module.exports = {
  forbidden: Object.entries(layerRanks).flatMap(layerRulesOf),
  options: {
    includeOnly: "^src/",
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.depcruise.json" },
  },
};
