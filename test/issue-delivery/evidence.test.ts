import { expect, test } from "bun:test";
import {
  assertPullRequestEvidence,
  assertSuccessfulChecks,
  isIssueReferencedInPullRequest,
} from "@/tooling/issue-delivery/github.ts";
import { applyEvent, initialState, type Event } from "@/tooling/issue-delivery/model.ts";

const sha = "0123456789abcdef0123456789abcdef01234567";
const other = "abcdef0123456789abcdef0123456789abcdef01";
const issue = { repo: "Keisei-Akiya/daneel" as const, number: 2 };

test("issue 番号は完全一致だけを参照とみなす", () => {
  expect(isIssueReferencedInPullRequest(2, "", "Closes #2")).toBe(true);
  expect(isIssueReferencedInPullRequest(2, "", "#21 abc#2")).toBe(false);
});

test("成功していない check と空の check は拒否する", () => {
  expect(() => assertSuccessfulChecks([])).toThrow();
  expect(() => assertSuccessfulChecks([{ conclusion: "FAILURE" }])).toThrow();
  expect(() => assertSuccessfulChecks([{ conclusion: "SUCCESS" }])).not.toThrow();
});

test("head が違う PR は証拠にならない", () => {
  const event: Event = { kind: "head-changed", phase: "review", round: 1, number: 3, sha };
  const pr = { number: 3, title: "#2", body: "", baseRefName: "main", state: "OPEN" };
  expect(() => assertPullRequestEvidence(issue, event, { ...pr, headRefOid: sha })).not.toThrow();
  expect(() => assertPullRequestEvidence(issue, event, { ...pr, headRefOid: other })).toThrow();
});

test("cleanup が失敗していなければ再試行できない", () => {
  const state = { ...initialState(issue), phase: "cleanup" as const };
  expect(() => applyEvent(state, { kind: "cleanup-retry", phase: "cleanup", round: 1 })).toThrow(
    "cleanup has not failed",
  );
});
