import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sources = ["apps/web", "modules", "platform", "packages"].map((dir) => path.join(root, dir));
const iconFile = "platform/ui/icons.tsx";
const require = createRequire(import.meta.url);
const ts = require(path.join(root, "node_modules/typescript"));
const alternativePackage =
  /^(?:react-icons(?:\/|$)|lucide-(?:react|vue|svelte|solid)(?:\/|$)|@heroicons\/|@tabler\/icons(?:-|\/|$)|@fortawesome\/|@phosphor-icons\/|@iconify\/|@radix-ui\/react-icons(?:\/|$)|@ant-design\/icons(?:\/|$)|@mui\/icons-material(?:\/|$)|@fluentui\/react-icons(?:\/|$)|solid-icons(?:\/|$)|feather-icons(?:\/|$)|unplugin-icons(?:\/|$))/u;
const glyph = /^(?:☰|↑|×|⚙|＋|\+|✕|✖|⌕|🔍|🔎|⚡|→|←|↓|›|‹|⋯|⋮|⋆|★|☆)$/u;
const iconPrefix = /^(?:☰|↑|×|⚙|＋|\+|✕|✖|⌕|🔍|🔎|⚡|→|←|↓|›|‹|⋯|⋮|⋆|★|☆)\s+[\p{L}\p{N}]{1,12}$/u;
const mainFile =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

function sourceSpecifier(node) {
  return node && ts.isStringLiteral(node) ? node.text : undefined;
}

function isIconGlyphControl(node) {
  if (!ts.isJsxElement(node)) return false;
  const tagName = node.openingElement.tagName;
  if (!ts.isIdentifier(tagName) || !/^(?:button|a|Link)$/u.test(tagName.text)) return false;
  const chunks = [];
  const collectText = (child) => {
    if (ts.isJsxText(child) || ts.isStringLiteral(child)) chunks.push(child.text.trim());
    else ts.forEachChild(child, collectText);
  };
  node.children.forEach(collectText);
  return chunks.some((text) => glyph.test(text) || iconPrefix.test(text));
}

export function checkSource(file, source) {
  const issues = [];
  const relative = path.relative(root, file).split(path.sep).join("/");
  const sourceFile = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      const specifier = sourceSpecifier(node.moduleSpecifier);
      if (specifier && alternativePackage.test(specifier)) {
        issues.push(`Alternative icon package '${specifier}' is forbidden; use platform/ui/icons.`);
      }
    }
    if (ts.isCallExpression(node)) {
      const isRequire = ts.isIdentifier(node.expression) && node.expression.text === "require";
      const isDynamicImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const specifier = sourceSpecifier(node.arguments[0]);
      if ((isRequire || isDynamicImport) && specifier && alternativePackage.test(specifier)) {
        issues.push(`Alternative icon package '${specifier}' is forbidden; use platform/ui/icons.`);
      }
    }
    if (
      relative !== iconFile &&
      (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
      ts.isIdentifier(node.tagName) &&
      node.tagName.text.toLowerCase() === "svg"
    ) {
      issues.push("Inline SVG is forbidden outside platform/ui/icons.tsx.");
    }
    if (isIconGlyphControl(node)) {
      issues.push(
        "Use a platform/ui/icons component instead of an icon-like glyph in button or link text.",
      );
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return [...new Set(issues)];
}

function tsxFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return tsxFiles(file);
    return entry.isFile() && (entry.name.endsWith(".tsx") || entry.name.endsWith(".ts"))
      ? [file]
      : [];
  });
}

if (mainFile) {
  const checkFileIndex = process.argv.indexOf("--check-file");
  const files =
    checkFileIndex >= 0
      ? [path.resolve(process.argv[checkFileIndex + 1] ?? "")]
      : sources.flatMap(tsxFiles);
  const failures = files.flatMap((file) =>
    checkSource(file, readFileSync(file, "utf8")).map(
      (message) => `${path.relative(root, file)}: ${message}`,
    ),
  );
  if (failures.length) {
    console.error(failures.join("\n"));
    process.exitCode = 1;
  }
}
