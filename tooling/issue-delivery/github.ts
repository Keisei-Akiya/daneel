import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Event, IssueRef } from "./model.ts";

const run = promisify(execFile);
const gh = async (args: ReadonlyArray<string>): Promise<string> => {
  const { stdout } = await run("gh", [...args], { maxBuffer: 1_000_000 });
  return stdout.trim();
};
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const parseRecord = (value: string): Record<string, unknown> => {
  const parsed: unknown = JSON.parse(value);
  if (!isRecord(parsed)) throw new Error("GitHub returned invalid JSON");
  return parsed;
};

export const assertSuccessfulChecks = (value: unknown): void => {
  if (!Array.isArray(value) || value.length === 0)
    throw new Error("PR must have at least one completed successful check");
  const allSuccessful = value.every((check) => {
    if (!isRecord(check)) return false;
    if ("conclusion" in check) return check["conclusion"] === "SUCCESS";
    return check["state"] === "SUCCESS";
  });
  if (!allSuccessful) throw new Error("PR checks must all be completed and successful");
};

export const pullRequestBranch = async (issue: IssueRef, number: number): Promise<string> => {
  const result = parseRecord(
    await gh(["pr", "view", String(number), "--repo", issue.repo, "--json", "headRefName"]),
  );
  if (typeof result["headRefName"] !== "string")
    throw new Error(`PR #${number} has no head branch`);
  return result["headRefName"];
};

export const assertOpenIssue = async (issue: IssueRef): Promise<void> => {
  const result = parseRecord(
    await gh(["issue", "view", String(issue.number), "--repo", issue.repo, "--json", "state"]),
  );
  if (result["state"] !== "OPEN") throw new Error(`issue #${issue.number} is not open`);
};

export const isIssueReferencedInPullRequest = (
  issueNumber: number,
  title: string,
  body: string,
): boolean => {
  const reference = new RegExp(`(?<![A-Za-z0-9_])#${issueNumber}(?![A-Za-z0-9_])`);
  return reference.test(title) || reference.test(body);
};

export const assertPullRequestEvidence = (
  issue: IssueRef,
  event: Extract<
    Event,
    {
      kind: "pr-registered" | "approved" | "merged" | "reviewed" | "head-changed" | "final-checked";
    }
  >,
  value: unknown,
): void => {
  if (!isRecord(value)) throw new Error("GitHub returned invalid PR data");
  const mergeCommit = isRecord(value["mergeCommit"]) ? value["mergeCommit"] : undefined;
  if (
    value["number"] !== event.number ||
    value["baseRefName"] !== "main" ||
    value["headRefOid"] !== event.sha
  )
    throw new Error("PR repo/base/head SHA does not match submitted evidence");
  if (
    typeof value["title"] !== "string" ||
    typeof value["body"] !== "string" ||
    !isIssueReferencedInPullRequest(issue.number, value["title"], value["body"])
  )
    throw new Error(`PR title/body must reference issue #${issue.number}`);
  if (
    event.kind === "approved" ||
    event.kind === "merged" ||
    (event.kind === "reviewed" && event.decision.kind === "approved")
  )
    assertSuccessfulChecks(value["statusCheckRollup"]);
  if (event.kind !== "merged" && event.kind !== "final-checked" && value["state"] !== "OPEN")
    throw new Error("PR must still be open at this delivery boundary");
  if (
    (event.kind === "merged" || event.kind === "final-checked") &&
    (typeof value["mergedAt"] !== "string" || mergeCommit?.["oid"] !== event.mergeSha)
  )
    throw new Error("GitHub merge state/commit does not match submitted evidence");
  if (event.kind === "approved" && value["state"] === "MERGED")
    throw new Error("approval must be submitted before merge");
};

export const assertEventEvidence = async (issue: IssueRef, event: Event): Promise<void> => {
  if (
    event.kind !== "pr-registered" &&
    event.kind !== "approved" &&
    event.kind !== "merged" &&
    event.kind !== "reviewed" &&
    event.kind !== "head-changed" &&
    event.kind !== "final-checked"
  )
    return;
  const pr = parseRecord(
    await gh([
      "pr",
      "view",
      String(event.number),
      "--repo",
      issue.repo,
      "--json",
      "number,title,body,baseRefName,headRefOid,state,mergedAt,mergeCommit,statusCheckRollup",
    ]),
  );
  assertPullRequestEvidence(issue, event, pr);
};
