import { readDrafts, writeDrafts } from "./draft-storage";
import { useRouter } from "@void/solid";
import { createSignal, onMount } from "solid-js";
import { createStore } from "solid-js/store";
import { fieldDefaults, pluginById } from "@/modules/plugin/client";
import { listRecipes } from "@/modules/imagine/client";
import { initialState, createTransition, type State, type View } from "./state";

export const transition = createTransition({ fieldDefaults, pluginById });

export function createConversationStore(props: { view?: View; threadId?: string }) {
  const [state, setState] = createStore<State>(initialState());
  const router = useRouter();
  let sequence = 0;
  const dispatch = (event: Parameters<typeof transition>[1]) => {
    const next = transition(state, event);
    setState(next);
    writeDrafts(next);
  };
  const view = () => props.view ?? "chat";
  const [recipeStatus, setRecipeStatus] = createSignal("");
  let prompt!: HTMLTextAreaElement;
  let log!: HTMLDivElement;

  const visitChat = (id: string) => {
    void router.visit(`/chat/${encodeURIComponent(id)}`, { preserveState: true });
  };
  const goChat = (id: string) => {
    dispatch({ type: "open-chat", id });
    visitChat(id);
  };
  const startNew = () => {
    dispatch({ type: "new-chat" });
    void router.visit("/", { preserveState: true });
  };
  const file = (index: number, selected: File) => {
    if (selected.type.startsWith("image/"))
      dispatch({
        type: "image-file",
        index,
        fileName: selected.name,
        previewUrl: URL.createObjectURL(selected),
      });
  };
  onMount(() => {
    setState(readDrafts());
    if (prompt) prompt.value = state.query;
    void listRecipes().then((recipes) => dispatch({ type: "recipes-loaded", recipes }));
    dispatch({ type: "view", view: view() });
    if (props.threadId) dispatch({ type: "open-chat", id: props.threadId });
  });
  onMount(() => {
    const node = log;
    if (node) node.scrollTop = node.scrollHeight;
  });

  return {
    state,
    view,
    recipeStatus,
    setRecipeStatus,
    goChat,
    startNew,
    visitChat,
    attachFile: file,
    dispatch,
    nextSequence: () => (sequence += 1),
    refs: {
      prompt: (element: HTMLTextAreaElement) => (prompt = element),
      log: (element: HTMLDivElement) => (log = element),
    },
  };
}
