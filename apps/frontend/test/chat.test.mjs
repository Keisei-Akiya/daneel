import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { currentMessages, initialState, transition } from "../lib/chat.ts";

const apply = (state, event) => transition(state, event);

describe("chat navigation state", () => {
  it("keeps a sent message available in the newly opened chat", () => {
    const sent = apply(initialState(), { type: "send", text: "hello", sequence: 1 });
    const userMessage = currentMessages(sent).find((message) => message.role === "user");

    assert.equal(sent.activeId, "chat-1");
    assert.equal(sent.view, "chat");
    assert.deepEqual(
      currentMessages(sent).map((message) => message.role),
      ["user", "assistant"],
    );
    assert.equal(userMessage?.text, "hello");
  });

  it("starts a fresh chat without discarding existing drafts", () => {
    const sent = apply(initialState(), { type: "send", text: "keep me", sequence: 1 });
    const fresh = apply(sent, { type: "new-chat" });

    assert.equal(fresh.activeId, null);
    assert.deepEqual(fresh.drafts, sent.drafts);
    assert.deepEqual(currentMessages(fresh), []);
  });

  it("opens a selected history entry with its previous messages", () => {
    const sent = apply(initialState(), { type: "send", text: "history item", sequence: 7 });
    const history = apply(sent, { type: "view", view: "history" });
    const selected = apply(history, { type: "open-chat", id: "chat-7" });
    const userMessage = currentMessages(selected).find((message) => message.role === "user");

    assert.equal(selected.view, "chat");
    assert.equal(selected.activeId, "chat-7");
    assert.equal(userMessage?.text, "history item");
  });

  it("retains a draft while moving between history and settings", () => {
    const drafted = apply(initialState(), {
      type: "query",
      value: "unfinished",
      suggestOpen: false,
    });
    const history = apply(drafted, { type: "view", view: "history" });
    const settings = apply(history, { type: "view", view: "settings" });

    assert.equal(settings.query, "unfinished");
  });
});
