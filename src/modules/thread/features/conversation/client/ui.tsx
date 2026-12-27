import "./styles.css";
import { createEffect, on, onMount } from "solid-js";
import { listRecipes } from "@/modules/imagine/client";
import { Composer } from "./composer";
import { MessageList } from "./message-list";
import { useThreadSession } from "./store";
import { currentMessages } from "./state";

export function Conversation(props: { threadId?: string }) {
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
    on([session.restored, () => props.threadId], ([restored, id]) => {
      if (!restored) return;
      const query = session.state.query;
      session.dispatch(id ? { type: "open-chat", id } : { type: "leave-thread" });
      prompt.value = query;
      log.scrollTop = log.scrollHeight;
    }),
  );
  onMount(() => {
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
        nextSequence={session.nextSequence}
        onSent={session.visit}
      />
    </section>
  );
}
