import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $ } from "bun";
import { removeMergedBranch } from "@/tooling/issue-delivery/cleanup.ts";

const repository = async () => {
  const base = await mkdtemp(join(tmpdir(), "cleanup-"));
  const root = join(base, "repo");
  const tree = join(base, "tree");
  await $`git init -q --bare -b main ${join(base, "origin.git")}`;
  await $`git clone -q ${join(base, "origin.git")} ${root}`.quiet();
  await $`git -C ${root} config user.email t@example.com && git -C ${root} config user.name t`;
  await $`git -C ${root} commit -q --allow-empty -m init && git -C ${root} push -q origin main`;
  await $`git -C ${root} worktree add -q -b feat/x ${tree}`;
  await Bun.write(join(tree, "a.txt"), "a");
  await $`git -C ${tree} add a.txt && git -C ${tree} commit -q -m a`;
  const sha = (await $`git -C ${tree} rev-parse HEAD`.text()).trim();
  return { base, root, tree, sha };
};
const merge = async (root: string) => {
  await $`git -C ${root} merge -q --squash feat/x && git -C ${root} commit -q -m squashed && git -C ${root} push -q origin main`.quiet();
};
const branches = async (root: string) =>
  (await $`git -C ${root} branch ${"--format=%(refname:short)"}`.text()).trim();
const hasWt = Bun.which("wt") !== null;

test.skipIf(!hasWt)(
  "squash マージ済みの作業ツリーとブランチを消し、再実行しても成功する",
  async () => {
    const { base, root, tree, sha } = await repository();
    await merge(root);
    await removeMergedBranch(root, { branch: "feat/x", sha });
    await removeMergedBranch(root, { branch: "feat/x", sha });
    expect([await branches(root), existsSync(tree)]).toEqual(["main", false]);
    await rm(base, { recursive: true, force: true });
  },
);

test.skipIf(!hasWt)("未コミットの変更があれば消さずに失敗する", async () => {
  const { base, root, tree, sha } = await repository();
  await merge(root);
  await Bun.write(join(tree, "dirty.txt"), "x");
  await expect(removeMergedBranch(root, { branch: "feat/x", sha })).rejects.toThrow();
  expect(existsSync(join(tree, "dirty.txt"))).toBe(true);
  await rm(base, { recursive: true, force: true });
});

test("PR に無いコミットがあれば消さずに失敗する", async () => {
  const { base, root, tree, sha } = await repository();
  await $`git -C ${tree} commit -q --allow-empty -m extra`;
  await expect(removeMergedBranch(root, { branch: "feat/x", sha })).rejects.toThrow(
    "not in the merged PR head",
  );
  expect(existsSync(tree)).toBe(true);
  await rm(base, { recursive: true, force: true });
});

test("main は消さない", async () => {
  await expect(removeMergedBranch(".", { branch: "main", sha: "x" })).rejects.toThrow("refusing");
});
