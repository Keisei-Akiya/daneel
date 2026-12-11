import { readFileSync } from "node:fs";
import ts from "typescript";

const tracked = (
  await new Response(Bun.spawn(["git", "ls-files"], { stdout: "pipe" }).stdout).text()
)
  .split("\n")
  .filter(Boolean);

const exempt = new Set<string>([".dependency-cruiser.cjs"]);
const forbiddenScript = tracked.filter((f) => /\.(m?js|cjs|sh)$/.test(f) && !exempt.has(f));

const forbiddenRunner = Object.entries(
  (JSON.parse(readFileSync("package.json", "utf8")).scripts ?? {}) as Record<string, string>,
)
  .filter(([, cmd]) => /(^|[\s&|;])(node|npx|npm|pnpm|yarn|sh|bash)\s/.test(cmd))
  .map(([name]) => `package.json scripts.${name}`);

const commentsIn = (file: string): number[] => {
  const text = readFileSync(file, "utf8");
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const starts = new Set<number>();
  const visit = (node: ts.Node): void => {
    for (const r of ts.getLeadingCommentRanges(text, node.getFullStart()) ?? []) starts.add(r.pos);
    for (const r of ts.getTrailingCommentRanges(text, node.getEnd()) ?? []) starts.add(r.pos);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return [...starts].map((pos) => source.getLineAndCharacterOfPosition(pos).line + 1);
};

const forbiddenComment = tracked
  .filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith(".d.ts"))
  .flatMap((f) => commentsIn(f).map((line) => `${f}:${line}`));

const forbiddenLockfile = tracked.filter((f) =>
  /(^|\/)(bun\.lockb?|package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock)$/.test(f),
);

const forbiddenInstall = Object.entries(
  (JSON.parse(readFileSync("package.json", "utf8")).scripts ?? {}) as Record<string, string>,
)
  .filter(([, cmd]) => /(^|[\s&|;])bun\s+(install|add|remove|update|i)(\s|$)/.test(cmd))
  .map(([name]) => `package.json scripts.${name}`);

const problems = [
  ...forbiddenLockfile.map((f) => `lockfile は aube-lock.yaml のみ: ${f}`),
  ...forbiddenInstall.map((f) => `依存管理は aube: ${f}`),
  ...forbiddenScript.map((f) => `ts と bun 以外の script: ${f}`),
  ...forbiddenRunner.map((f) => `bun 以外の実行: ${f}`),
  ...forbiddenComment.map((f) => `コメント禁止: ${f}`),
];

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
