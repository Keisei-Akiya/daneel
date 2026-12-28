import { execFile } from "node:child_process";
import { dirname } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

export type CleanupTarget = { branch: string; sha: string };

const git = async (root: string, ...args: ReadonlyArray<string>): Promise<string> =>
  (await run("git", ["-C", root, ...args])).stdout.trim();

const branchHead = (root: string, branch: string): Promise<string | undefined> =>
  git(root, "rev-parse", "--verify", "--quiet", `refs/heads/${branch}`).catch(() => undefined);

export const mainWorktree = async (cwd: string): Promise<string> =>
  dirname(await git(cwd, "rev-parse", "--path-format=absolute", "--git-common-dir"));

export const removeMergedBranch = async (
  root: string,
  { branch, sha }: CleanupTarget,
): Promise<void> => {
  if (branch === "main") throw new Error("refusing to remove main");
  const head = await branchHead(root, branch);
  if (head === undefined) return;
  await git(root, "merge-base", "--is-ancestor", head, sha).catch(() => {
    throw new Error(`local ${branch} has commits that are not in the merged PR head`);
  });
  if ((await git(root, "branch", "--show-current")) === "main")
    await git(root, "pull", "--ff-only", "origin", "main");
  else await git(root, "fetch", "origin", "main:main");
  const { stdout, stderr } = await run("wt", ["-C", root, "remove", branch, "--foreground"]);
  if ((await branchHead(root, branch)) !== undefined)
    throw new Error(`wt kept ${branch}: ${`${stdout}\n${stderr}`.trim()}`);
};
