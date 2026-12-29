import "./styles.css";
import { createEffect, createSignal, onSettled, Show, untrack } from "solid-js";
import { listRecipes, type ImagePick } from "@/modules/imagine/client";
import { listCategories, listProfiles, ProfilePicker } from "@/modules/profile/client";
import { Composer } from "@/modules/thread/features/conversation/client/composer";
import { MessageList } from "@/modules/thread/features/conversation/client/message-list";
import { currentMessages } from "@/modules/thread/features/conversation/client/state";
import { useThreadSession } from "@/modules/thread/features/conversation/client/store";

export function Conversation(props: { threadId?: string | undefined }) {
  const session = useThreadSession();
  let prompt!: HTMLTextAreaElement;
  let log!: HTMLDivElement;
  const [picking, setPicking] = createSignal<ImagePick>();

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
  const scrollToEnd = () => requestAnimationFrame(() => (log.scrollTop = log.scrollHeight));
  const showCategories = (index: number) => {
    const threadId = session.state.activeId;
    if (!threadId) return;
    void listCategories()
      .then((categories) => {
        session.dispatch({ type: "profile-categories-loaded", threadId, index, categories });
        scrollToEnd();
      })
      .catch((error: unknown) => console.error("profile categories failed", error));
  };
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
        onEdit={(index, recipeName) => {
          session.dispatch({ type: "edit-recipe", index, recipeName });
          scrollToEnd();
        }}
        onSaved={(index, recipeName) => {
          const threadId = session.state.activeId;
          if (!threadId) return;
          void listRecipes().then((recipes) => {
            session.dispatch({ type: "recipes-loaded", recipes });
            session.dispatch({ type: "recipe-saved", threadId, index, recipeName });
            scrollToEnd();
          });
        }}
        onDelete={(index, recipeName) => {
          session.dispatch({ type: "request-recipe-delete", index, recipeName });
          scrollToEnd();
        }}
        onDeleted={(index, recipeName) => {
          const threadId = session.state.activeId;
          if (!threadId) return;
          void listRecipes()
            .catch(() => session.state.recipes.filter((recipe) => recipe.name !== recipeName))
            .then((recipes) => {
              session.dispatch({ type: "recipes-loaded", recipes });
              session.dispatch({ type: "recipe-deleted", threadId, index, recipeName });
              scrollToEnd();
            });
        }}
        onDeleteCancelled={(index, recipeName) => {
          session.dispatch({ type: "recipe-delete-cancelled", index, recipeName });
          scrollToEnd();
        }}
        onStarted={(index, jobId) => {
          const threadId = session.state.activeId;
          if (threadId) session.dispatch({ type: "job-started", threadId, index, jobId });
          requestAnimationFrame(() => {
            log.scrollTop = log.scrollHeight;
          });
        }}
        onProfileList={showCategories}
        onPickProfile={setPicking}
        onProfileCreate={(index) => {
          session.dispatch({ type: "profile-create-requested", index });
          scrollToEnd();
        }}
        onProfileCategory={(index, categoryId, categoryName) => {
          const threadId = session.state.activeId;
          if (!threadId) return;
          void listProfiles(categoryId ?? undefined).then((profiles) => {
            session.dispatch({
              type: "profile-list-loaded",
              threadId,
              index,
              categoryId,
              categoryName,
              profiles,
            });
            scrollToEnd();
          });
        }}
        onProfileCreated={(index, profile) => {
          const threadId = session.state.activeId;
          if (!threadId) return;
          session.dispatch({ type: "profile-created", threadId, index, profile });
          scrollToEnd();
        }}
      />
      <Show when={picking()}>
        {(pick) => (
          <ProfilePicker
            onClose={() => setPicking(undefined)}
            onPick={(profile) => {
              const threadId = session.state.activeId;
              if (threadId) {
                session.dispatch({
                  type: "profile-picked",
                  threadId,
                  pick: untrack(pick),
                  profileId: profile.id,
                });
              }
              setPicking(undefined);
            }}
          />
        )}
      </Show>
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
