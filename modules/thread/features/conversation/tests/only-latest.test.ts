import { expect, test } from "bun:test";
import type { Message } from "@/modules/thread/domain";
import {
  createTransition,
  initialState,
  type Event,
  type State,
} from "@/modules/thread/features/conversation/client/state";

const transition = createTransition({ fieldDefaults: () => ({}), pluginById: () => null });
const threadId = "thread-1";
const recipeName = "r";
const profile = { id: "p", name: "p", description: "", mediaType: "image/png", createdAt: "" };

const operations = (index: number): Event[] => [
  { type: "choose-recipe", index, recipeName },
  { type: "edit-recipe", index, recipeName },
  { type: "request-recipe-delete", index, recipeName },
  { type: "recipe-delete-cancelled", index, recipeName },
  { type: "profile-create-requested", index },
  { type: "profile-artifact-selected", index, imageUrl: "/artifact.png" },
  {
    type: "profile-picked",
    threadId,
    pick: { index, slot: "a", images: {} },
    profileId: "p",
  },
];

const results = (index: number): Event[] => [
  { type: "recipe-deleted", threadId, index, recipeName },
  { type: "recipe-saved", threadId, index, recipeName },
  { type: "job-started", threadId, index, jobId: "j" },
  { type: "profile-categories-loaded", threadId, index, categories: [] },
  {
    type: "profile-list-loaded",
    threadId,
    index,
    categoryId: null,
    categoryName: "c",
    profiles: [],
  },
  { type: "profile-created", threadId, index, profile },
];

const start = (messages: Message[]): State => ({
  ...initialState(),
  activeId: threadId,
  drafts: { [threadId]: messages },
  recipes: [{ name: recipeName, validation: 1, slots: [], ui: { fields: [] } }],
});

const messagesOf = (state: State): Message[] => state.drafts[threadId] ?? [];

const check = (before: State, event: Event, operation: boolean, index: number): State => {
  const after = transition(before, event);
  const old = messagesOf(before);
  const next = messagesOf(after);
  const upper = index !== old.length - 1;
  if (operation && upper) expect(after).toBe(before);
  const kept = old.slice(0, -1);
  expect(next.filter((message) => kept.includes(message))).toEqual(kept);
  if (!operation && upper) expect(next.at(-1)).toBe(old.at(-1)!);
  return after;
};

const walk = (state: State, depth: number): void => {
  if (depth === 0) return;
  messagesOf(state).forEach((_, index) => {
    [true, false].forEach((operation) => {
      (operation ? operations : results)(index).forEach((event) => {
        const after = check(state, event, operation, index);
        if (after !== state) walk(after, depth - 1);
      });
    });
  });
};

test("どの順で操作しても、上のカードは操作できず、遅れた結果は一番下を奪わない", () => {
  const user: Message = { role: "user", text: "猫", pluginId: null };
  walk(start([user, { role: "assistant", kind: "recipe-choice", text: "猫" }]), 4);
  walk(start([user, { role: "assistant", kind: "profile-menu" }]), 4);
});
