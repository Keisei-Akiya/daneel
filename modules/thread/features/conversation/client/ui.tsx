import "./styles.css";
import { createEffect, onSettled, untrack } from "solid-js";
import { listRecipes } from "@/modules/imagine/client";
import { listCategories, listProfiles } from "@/modules/profile/client";
import { Composer } from "@/modules/thread/features/conversation/client/composer";
import { MessageList } from "@/modules/thread/features/conversation/client/message-list";
import { currentMessages } from "@/modules/thread/features/conversation/client/state";
import { useThreadSession } from "@/modules/thread/features/conversation/client/store";

export function Conversation(props: { threadId?: string | undefined }) {
  const session = useThreadSession();
  let prompt!: HTMLTextAreaElement;
  let log!: HTMLDivElement;

  createEffect(
    () => ({ id: props.threadId, query: untrack(() => session.state.query) }),
    ({ id, query }) => {
      session.dispatch(id ? { type: "open-chat", id } : { type: "leave-thread" });
      prompt.value = query;
      requestAnimationFrame(() => {
        log.scrollTop = log.scrollHeight;
      });
    },
  );
  onSettled(() => {
    void listRecipes().then((recipes) => session.dispatch({ type: "recipes-loaded", recipes }));
  });

  return (
    <section class="view on">
      <MessageList
        ref={(element) => (log = element)}
        messages={currentMessages(session.state)}
        recipes={session.state.recipes}
        onChoose={(index, recipeName) => {
          session.dispatch({ type: "choose-recipe", index, recipeName });
          requestAnimationFrame(() => {
            log.scrollTop = log.scrollHeight;
          });
        }}
        onStarted={(index, jobId) => {
          const threadId = session.state.activeId;
          if (threadId) session.dispatch({ type: "job-started", threadId, index, jobId });
          requestAnimationFrame(() => {
            log.scrollTop = log.scrollHeight;
          });
        }}
        onProfileList={() => {
          void listCategories()
            .then((categories) => {
              session.dispatch({ type: "profile-categories-loaded", categories });
              requestAnimationFrame(() => (log.scrollTop = log.scrollHeight));
            })
            .catch((error: unknown) => console.error("profile categories failed", error));
        }}
        onProfileCreate={() => {
          session.dispatch({ type: "profile-create-requested" });
          requestAnimationFrame(() => (log.scrollTop = log.scrollHeight));
        }}
        onProfileCategory={(categoryId, categoryName) => {
          void listProfiles(categoryId ?? undefined).then((profiles) => {
            session.dispatch({ type: "profile-list-loaded", categoryId, categoryName, profiles });
            requestAnimationFrame(() => (log.scrollTop = log.scrollHeight));
          });
        }}
        onProfileCreated={(profile) => {
          session.dispatch({ type: "profile-created", profile });
          requestAnimationFrame(() => (log.scrollTop = log.scrollHeight));
        }}
      />
      <Composer
        ref={(element) => (prompt = element)}
        state={session.state}
        dispatch={session.dispatch}
        newThreadId={session.newThreadId}
        onSent={session.visit}
      />
    </section>
  );
}
