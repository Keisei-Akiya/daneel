import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { checkSource } from "../../src/scripts/check-frontend-icons.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const frontend = path.join(root, "src");

const cases = [
  {
    name: "rejects imports from alternative icon packages",
    file: "components/Example.tsx",
    source: 'import { Menu } from "lucide-react"; export const View = () => <Menu />;',
    message: /alternative icon package/i,
  },
  {
    name: "rejects dynamic imports and require calls for alternative icon packages",
    file: "components/Example.tsx",
    source:
      'const load = () => import("react-icons"); const icons = require("@tabler/icons-react");',
    message: /alternative icon package/i,
  },
  {
    name: "does not mistake comments and prose for imports or icons",
    file: "components/Example.tsx",
    source:
      'const note = "react-icons is not used; ↑ is a prose example"; // <svg>\nexport const View = () => <p>↑ is mentioned in documentation</p>;',
    allow: true,
  },
  {
    name: "rejects inline SVG outside the brand-logo exception",
    file: "components/Example.tsx",
    source: 'export const View = () => <svg viewBox="0 0 1 1" />;',
    message: /Inline SVG/,
  },
  {
    name: "rejects icon-only and icon-prefixed button glyphs",
    file: "components/Example.tsx",
    source: "export const View = () => <><button>↑</button><button>＋ 新規</button></>;",
    message: /lucide-solid component/,
  },
  {
    name: "rejects icon glyphs in native and component links",
    file: "components/Example.tsx",
    source:
      'import { Link } from "@void/solid"; export const View = () => <><a href="/settings">⚙ 設定</a><Link href="/history">› 履歴</Link></>;',
    message: /button or link text/,
  },
  {
    name: "allows link prose containing a glyph-like character",
    file: "components/Example.tsx",
    source: 'export const View = () => <a href="/guide">記号の説明: ↑ 上向き記号の意味</a>;',
    allow: true,
  },
  {
    name: "allows ordinary prose and real lucide-solid JSX",
    file: "components/Example.tsx",
    source:
      'import { Send } from "lucide-solid"; export const View = () => <button aria-label="送信"><Send size={16} aria-hidden="true" /> 送信する</button>;',
    allow: true,
  },
  {
    name: "allows inline SVG within the explicit brand-logo directory",
    file: "components/brand/BrandLogo.tsx",
    source: 'export const Brand = () => <svg aria-label="Brand" />;',
    allow: true,
  },
  {
    name: "documents that computed icon content is outside the text heuristic",
    file: "components/Example.tsx",
    source: "export const View = () => <button>{iconText}</button>;",
    allow: true,
  },
];

for (const item of cases) {
  test(item.name, () => {
    const issues = checkSource(path.join(frontend, item.file), item.source);
    if (item.allow) assert.deepEqual(issues, []);
    else
      assert.ok(
        issues.some((issue) => item.message.test(issue)),
        issues.join("\n"),
      );
  });
}

test("CLI lint accepts clean source and rejects icon glyph controls", () => {
  const temporaryDirectory = mkdtempSync(path.join(os.tmpdir(), "daneel-icon-policy-"));
  const sourceFile = path.join(temporaryDirectory, "fixture.tsx");
  const checker = path.join(root, "src/scripts/check-frontend-icons.ts");
  try {
    writeFileSync(sourceFile, 'export const View = () => <a href="/guide">ガイド</a>;');
    const clean = spawnSync(process.execPath, [checker, "--check-file", sourceFile], {
      encoding: "utf8",
    });
    assert.equal(clean.status, 0, clean.stderr);

    writeFileSync(sourceFile, 'export const View = () => <a href="/next">› 次へ</a>;');
    const violation = spawnSync(process.execPath, [checker, "--check-file", sourceFile], {
      encoding: "utf8",
    });
    assert.equal(violation.status, 1, violation.stderr);
    assert.match(violation.stderr, /button or link text/);
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});
