import "./styles.css";
import { createEffect, onSettled, untrack } from "solid-js";
import { listRecipes } from "@/modules/imagine/client";
import { Composer } from "@/modules/thread/features/conversation/client/composer";
import { MessageList } from "@/modules/thread/features/conversation/client/message-list";
import { currentMessages } from "@/modules/thread/features/conversation/client/state";
import { useThreadSession } from "@/modules/thread/features/conversation/client/store";

export function Conversation(props: { threadId?: string | undefined }) {
  const session = useThreadSession();
  let prompt!: HTMLTextAreaElement;
  let log!: HTMLDivElement;

  const attachFile = (index: number, file: File) => {
    if (file.type.startsWith("image/"))
      session.dispatch({
        type: "image-file",
        index,
        fileName: file.name,
        previewUrl: URL.createObjectURL(file),
      });
  };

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
        onFile={attachFile}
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
