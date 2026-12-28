import {
  condition,
  defineQuery,
  defineUpdate,
  proxyActivities,
  setHandler,
} from "@temporalio/workflow";
import type * as activities from "./activities.ts";
import {
  applyEvent,
  assertEvent,
  finishCleanup,
  initialState,
  isEvent,
  type DeliveryState,
  type IssueRef,
} from "./model.ts";

export const getDeliveryState = defineQuery<DeliveryState>("getDeliveryState");
export const submitDeliveryEvent = defineUpdate<DeliveryState, [unknown]>("submitDeliveryEvent");

const { cleanupLocalBranch } = proxyActivities<typeof activities>({
  startToCloseTimeout: "5 minutes",
  retry: { maximumAttempts: 1 },
});

const causeMessage = (error: unknown): string =>
  error instanceof Error
    ? error.cause instanceof Error
      ? error.cause.message
      : error.message
    : String(error);

export const issueDelivery = async (issue: IssueRef): Promise<DeliveryState> => {
  let state = initialState(issue);
  setHandler(getDeliveryState, () => state);
  setHandler(
    submitDeliveryEvent,
    (input) => {
      if (!isEvent(input)) throw new Error("invalid event payload");
      state = applyEvent(state, input);
      return state;
    },
    {
      validator: (input) => {
        if (!isEvent(input)) throw new Error("invalid event payload");
        assertEvent(state, input);
      },
    },
  );
  while (state.phase !== "complete") {
    await condition(() => state.phase === "cleanup" && state.cleanupError === undefined);
    if (!state.pr) throw new Error("cleanup requires a registered PR");
    const error = await cleanupLocalBranch(issue, state.pr).then(() => undefined, causeMessage);
    state = finishCleanup(state, error);
  }
  return state;
};
