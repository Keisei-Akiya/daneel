import { fileURLToPath } from "node:url";
import { mainWorktree, removeMergedBranch } from "./cleanup.ts";
import { pullRequestBranch } from "./github.ts";
import type { IssueRef } from "./model.ts";

export const cleanupLocalBranch = async (
  issue: IssueRef,
  pr: { number: number; sha: string },
): Promise<void> => {
  const root = await mainWorktree(fileURLToPath(new URL(".", import.meta.url)));
  await removeMergedBranch(root, {
    branch: await pullRequestBranch(issue, pr.number),
    sha: pr.sha,
  });
};
