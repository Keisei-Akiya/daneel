import "./styles.css";
import { createEffect, createSignal, onSettled, Show, untrack } from "solid-js";
import { listRecipes, type ImagePick } from "@/modules/imagine/client";
import { listCategories, listProfiles, ProfilePicker } from "@/modules/profile/client";
import { ProfileArtifactPicker } from "@/modules/job/client";
import { Composer } from "@/modules/thread/features/conversation/client/composer";
import { MessageList } from "@/modules/thread/features/conversation/client/message-list";
import { currentMessages } from "@/modules/thread/features/conversation/client/state";
import { useThreadSession } from "@/modules/thread/features/conversation/client/store";

export function Conversation(props: { threadId?: string | undefined }) {
  const session = useThreadSession();
  let prompt!: HTMLTextAreaElement;
  let log!: HTMLDivElement;
  const [picking, setPicking] = createSignal<ImagePick>();
  const [artifactPicking, setArtifactPicking] = createSignal<number>();

  createEffect(
    () => ({ id: props.threadId, query: untrack(() => session.state.query) }),
    ({ id, query }) => {
      session.dispatch(id ? { type: "open-chat", id } : { type: "leave-thread" });
      prompt.value = query;
    },
  );
  let pinned = true;
  const follow = () => {
    if (pinned) log.scrollTop = log.scrollHeight;
  };
  createEffect(
    () => currentMessages(session.state).at(-1),
    () => {
      pinned = true;
      requestAnimationFrame(follow);
    },
  );
  const showCategories = (index: number) => {
    const threadId = session.state.activeId;
    if (!threadId) return;
    void listCategories()
      .then((categories) => {
        session.dispatch({ type: "profile-categories-loaded", threadId, index, categories });
      })
      .catch((error: unknown) => console.error("profile categories failed", error));
  };
  onSettled(() => {
    void listRecipes().then((recipes) => session.dispatch({ type: "recipes-loaded", recipes }));
    let top = log.scrollTop;
    const track = () => {
      const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
      if (atBottom) pinned = true;
      else if (log.scrollTop < top) pinned = false;
      top = log.scrollTop;
    };
    const resized = new ResizeObserver(follow);
    resized.observe(log);
    resized.observe(log.firstElementChild!);
    log.addEventListener("scroll", track, { passive: true });
    return () => {
      resized.disconnect();
      log.removeEventListener("scroll", track);
    };
  });

  return (
    <section class="view on">
      <MessageList
        ref={(element) => (log = element)}
        messages={currentMessages(session.state)}
        recipes={session.state.recipes}
        onChoose={(index, recipeName) => {
          session.dispatch({ type: "choose-recipe", index, recipeName });
        }}
        onEdit={(index, recipeName) => {
          session.dispatch({ type: "edit-recipe", index, recipeName });
        }}
        onSaved={(index, recipeName) => {
          const threadId = session.state.activeId;
          if (!threadId) return;
          void listRecipes().then((recipes) => {
            session.dispatch({ type: "recipes-loaded", recipes });
            session.dispatch({ type: "recipe-saved", threadId, index, recipeName });
          });
        }}
        onDelete={(index, recipeName) => {
          session.dispatch({ type: "request-recipe-delete", index, recipeName });
        }}
        onDeleted={(index, recipeName) => {
          const threadId = session.state.activeId;
          if (!threadId) return;
          void listRecipes()
            .catch(() => session.state.recipes.filter((recipe) => recipe.name !== recipeName))
            .then((recipes) => {
              session.dispatch({ type: "recipes-loaded", recipes });
              session.dispatch({ type: "recipe-deleted", threadId, index, recipeName });
            });
        }}
        onDeleteCancelled={(index, recipeName) => {
          session.dispatch({ type: "recipe-delete-cancelled", index, recipeName });
        }}
        onStarted={(index, jobId) => {
          const threadId = session.state.activeId;
          if (threadId) session.dispatch({ type: "job-started", threadId, index, jobId });
        }}
        onProfileList={showCategories}
        onPickProfile={setPicking}
        onProfileCreate={(index) => {
          session.dispatch({ type: "profile-create-requested", index });
        }}
        onPickArtifact={setArtifactPicking}
        onClearArtifact={(index) => session.dispatch({ type: "profile-artifact-selected", index })}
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
          });
        }}
        onProfileCreated={(index, profile) => {
          const threadId = session.state.activeId;
          if (!threadId) return;
          session.dispatch({ type: "profile-created", threadId, index, profile });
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
      <Show when={artifactPicking() !== undefined}>
        <ProfileArtifactPicker
          onClose={() => setArtifactPicking(undefined)}
          onPick={(imageUrl) => {
            const index = artifactPicking();
            if (index !== undefined)
              session.dispatch({ type: "profile-artifact-selected", index, imageUrl });
            setArtifactPicking(undefined);
          }}
        />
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
