export const repository = "Keisei-Akiya/daneel";

export type IssueRef = { repo: typeof repository; number: number };
export type Phase =
  | "test-preparation"
  | "implementation"
  | "verification"
  | "pr-registration"
  | "review"
  | "approval"
  | "merge-confirmation"
  | "final-check"
  | "cleanup"
  | "complete";
export type Decision =
  | { kind: "approved" }
  | { kind: "changes-requested"; detail: string }
  | { kind: "waiting"; detail: string };
export type Evidence = { command: string; result: string; exitCode: number };
export type Event =
  | { kind: "prepared"; phase: "test-preparation"; round: number; acceptanceCriteria: string }
  | { kind: "implemented"; phase: "implementation"; round: number; sha: string }
  | { kind: "verified"; phase: "verification"; round: number; sha: string; evidence: Evidence }
  | { kind: "pr-registered"; phase: "pr-registration"; round: number; number: number; sha: string }
  | {
      kind: "reviewed";
      phase: "review";
      round: number;
      number: number;
      sha: string;
      decision: Decision;
    }
  | { kind: "approved"; phase: "approval"; round: number; number: number; sha: string }
  | {
      kind: "head-changed";
      phase: "review" | "approval" | "merge-confirmation";
      round: number;
      number: number;
      sha: string;
    }
  | {
      kind: "merged";
      phase: "merge-confirmation";
      round: number;
      number: number;
      sha: string;
      mergeSha: string;
    }
  | {
      kind: "final-checked";
      phase: "final-check";
      round: number;
      number: number;
      sha: string;
      mergeSha: string;
      evidence: Evidence;
    }
  | { kind: "cleanup-retry"; phase: "cleanup"; round: number };

export type DeliveryState = {
  issue: IssueRef;
  phase: Phase;
  round: number;
  revision: number;
  acceptanceCriteria?: string;
  implementationSha?: string;
  verification?: Evidence;
  pr?: { number: number; sha: string };
  review?: Decision;
  mergeSha?: string;
  cleanupError?: string;
  lastEvent?: string;
};

export const initialState = (issue: IssueRef): DeliveryState => ({
  issue,
  phase: "test-preparation",
  round: 1,
  revision: 0,
});
const validSha = (value: string): boolean => /^[a-f0-9]{40}$/u.test(value);

export const isEvent = (value: unknown): value is Event => {
  if (typeof value !== "object" || value === null) return false;
  if (!("kind" in value) || !("phase" in value) || !("round" in value)) return false;
  if (
    typeof value.kind !== "string" ||
    typeof value.phase !== "string" ||
    typeof value.round !== "number" ||
    !Number.isSafeInteger(value.round) ||
    value.round < 1
  )
    return false;
  if ("sha" in value && (typeof value.sha !== "string" || !validSha(value.sha))) return false;
  if ("mergeSha" in value && (typeof value.mergeSha !== "string" || !validSha(value.mergeSha)))
    return false;
  if (
    "number" in value &&
    (typeof value.number !== "number" || !Number.isSafeInteger(value.number) || value.number < 1)
  )
    return false;
  if ("acceptanceCriteria" in value && typeof value.acceptanceCriteria !== "string") return false;
  if (
    "evidence" in value &&
    (typeof value.evidence !== "object" ||
      value.evidence === null ||
      !("command" in value.evidence) ||
      !("result" in value.evidence) ||
      !("exitCode" in value.evidence) ||
      typeof value.evidence.command !== "string" ||
      typeof value.evidence.result !== "string" ||
      typeof value.evidence.exitCode !== "number" ||
      !Number.isSafeInteger(value.evidence.exitCode))
  )
    return false;
  if (
    "decision" in value &&
    (typeof value.decision !== "object" ||
      value.decision === null ||
      !("kind" in value.decision) ||
      !["approved", "changes-requested", "waiting"].includes(String(value.decision.kind)))
  )
    return false;
  return [
    "prepared",
    "implemented",
    "verified",
    "pr-registered",
    "reviewed",
    "approved",
    "head-changed",
    "merged",
    "final-checked",
    "cleanup-retry",
  ].includes(value.kind);
};

export const assertEvent = (state: DeliveryState, event: Event): void => {
  const kinds = [
    "prepared",
    "implemented",
    "verified",
    "pr-registered",
    "reviewed",
    "approved",
    "head-changed",
    "merged",
    "final-checked",
    "cleanup-retry",
  ];
  if (!event || typeof event !== "object" || !kinds.includes(event.kind))
    throw new Error("unsupported event kind");
  const expectedPhase = {
    prepared: "test-preparation",
    implemented: "implementation",
    verified: "verification",
    "pr-registered": "pr-registration",
    reviewed: "review",
    approved: "approval",
    merged: "merge-confirmation",
    "final-checked": "final-check",
    "cleanup-retry": "cleanup",
  } as const;
  if (
    (event.kind !== "head-changed" && event.phase !== expectedPhase[event.kind]) ||
    (event.kind === "head-changed" &&
      !["review", "approval", "merge-confirmation"].includes(event.phase)) ||
    event.phase !== state.phase ||
    event.round !== state.round
  )
    throw new Error(`stale event: expected ${state.phase} round ${state.round}`);
  if (event.kind === "cleanup-retry" && state.cleanupError === undefined)
    throw new Error("cleanup has not failed");
  if (
    (event.kind === "implemented" ||
      event.kind === "verified" ||
      event.kind === "pr-registered" ||
      event.kind === "reviewed" ||
      event.kind === "approved" ||
      event.kind === "head-changed" ||
      event.kind === "merged" ||
      event.kind === "final-checked") &&
    (typeof event.sha !== "string" || !validSha(event.sha))
  )
    throw new Error("SHA must be 40 lowercase hexadecimal characters");
  if (
    (event.kind === "merged" || event.kind === "final-checked") &&
    (typeof event.mergeSha !== "string" || !validSha(event.mergeSha))
  )
    throw new Error("merge SHA must be 40 lowercase hexadecimal characters");
  if (
    (event.kind === "verified" || event.kind === "final-checked") &&
    (!event.evidence ||
      typeof event.evidence.command !== "string" ||
      typeof event.evidence.result !== "string" ||
      !Number.isSafeInteger(event.evidence.exitCode) ||
      event.evidence.exitCode !== 0 ||
      !event.evidence.command.trim() ||
      !event.evidence.result.trim())
  )
    throw new Error("evidence command and result are required");
  if (
    event.kind === "prepared" &&
    (typeof event.acceptanceCriteria !== "string" || !event.acceptanceCriteria.trim())
  )
    throw new Error("acceptance criteria are required");
  if (
    (event.kind === "pr-registered" ||
      event.kind === "reviewed" ||
      event.kind === "approved" ||
      event.kind === "head-changed" ||
      event.kind === "merged" ||
      event.kind === "final-checked") &&
    (!Number.isSafeInteger(event.number) || event.number < 1)
  )
    throw new Error("PR number must be a positive integer");
  if (
    event.kind === "reviewed" &&
    (!event.decision ||
      !["approved", "changes-requested", "waiting"].includes(event.decision.kind) ||
      (event.decision.kind !== "approved" &&
        (typeof event.decision.detail !== "string" || !event.decision.detail.trim())))
  )
    throw new Error("review decision is invalid");
  if (event.kind === "verified" && state.implementationSha !== event.sha)
    throw new Error("verification SHA does not match implementation SHA");
  if (event.kind === "pr-registered" && state.implementationSha !== event.sha)
    throw new Error("PR SHA does not match implementation SHA");
  if (
    event.kind === "head-changed" &&
    (!state.pr ||
      state.pr.number !== event.number ||
      state.pr.sha !== state.implementationSha ||
      event.sha === state.pr.sha)
  )
    throw new Error("head change must identify the current PR and a different head SHA");
  if (
    (event.kind === "reviewed" ||
      event.kind === "approved" ||
      event.kind === "merged" ||
      event.kind === "final-checked") &&
    (!state.pr || state.pr.number !== event.number || state.pr.sha !== event.sha)
  )
    throw new Error("evidence must match the current PR and SHA");
  if (event.kind === "final-checked" && state.mergeSha !== event.mergeSha)
    throw new Error("final confirmation must match the recorded merge SHA");
  if (
    event.kind === "approved" &&
    (!state.pr || state.pr.number !== event.number || state.pr.sha !== event.sha)
  )
    throw new Error("approval must bind to the current PR and SHA");
  if (
    event.kind === "merged" &&
    (!state.pr ||
      state.pr.number !== event.number ||
      state.pr.sha !== event.sha ||
      !validSha(event.mergeSha))
  )
    throw new Error("merge evidence must bind to the current PR and SHA and include merge SHA");
};

export const applyEvent = (state: DeliveryState, event: Event): DeliveryState => {
  assertEvent(state, event);
  const base = { ...state, lastEvent: event.kind };
  switch (event.kind) {
    case "prepared":
      return { ...base, acceptanceCriteria: event.acceptanceCriteria, phase: "implementation" };
    case "implemented":
      return { ...base, implementationSha: event.sha, phase: "verification" };
    case "verified":
      if (state.implementationSha !== event.sha)
        throw new Error("verification SHA does not match implementation SHA");
      return { ...base, verification: event.evidence, phase: "pr-registration" };
    case "pr-registered":
      if (state.implementationSha !== event.sha)
        throw new Error("PR SHA does not match implementation SHA");
      return { ...base, pr: { number: event.number, sha: event.sha }, phase: "review" };
    case "reviewed":
      if (!state.pr || state.pr.number !== event.number || state.pr.sha !== event.sha)
        throw new Error("review evidence does not match current PR and SHA");
      if (event.decision.kind === "changes-requested") {
        const revised = {
          ...base,
          review: event.decision,
          round: state.round + 1,
          revision: state.revision + 1,
          phase: "implementation" as const,
        };
        delete revised.verification;
        return revised;
      }
      if (event.decision.kind === "waiting") return { ...base, review: event.decision };
      return { ...base, review: event.decision, phase: "approval" };
    case "head-changed": {
      const changed = {
        ...base,
        implementationSha: event.sha,
        round: state.round + 1,
        revision: state.revision + 1,
        phase: "verification" as const,
      };
      delete changed.verification;
      delete changed.pr;
      delete changed.review;
      delete changed.mergeSha;
      return changed;
    }
    case "approved":
      return { ...base, phase: "merge-confirmation" };
    case "merged":
      return { ...base, mergeSha: event.mergeSha, phase: "final-check" };
    case "final-checked":
      return { ...base, phase: "cleanup" };
    case "cleanup-retry": {
      const retried = { ...base };
      delete retried.cleanupError;
      return retried;
    }
    default:
      throw new Error("unsupported event kind");
  }
};

export const finishCleanup = (state: DeliveryState, error: string | undefined): DeliveryState =>
  error === undefined ? { ...state, phase: "complete" } : { ...state, cleanupError: error };
