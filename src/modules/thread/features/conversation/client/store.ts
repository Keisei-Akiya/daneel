import { useRouter } from "@void/solid";
import { createSignal, onCleanup, onMount } from "solid-js";
import { createStore } from "solid-js/store";
import { fieldDefaults, pluginById } from "@/modules/plugin/client";
import { listRecipes } from "@/modules/imagine/client";
import { bindDrawerInput } from "@/platform/ui/drawer-input";
import { preferredTheme, type Theme } from "@/platform/ui/theme";
import { initialState, createTransition, type State, type View } from "./state";

export const transition = createTransition({ fieldDefaults, pluginById });

export function createConversationStore(props: { view?: View; threadId?: string }) {
  const [state, setState] = createStore<State>(initialState());
  const router = useRouter();
  let sequence = 0;
  const dispatch = (event: Parameters<typeof transition>[1]) => {
    const next = transition(state, event);
    setState(next);
    try {
      localStorage.setItem("daneel-drafts", JSON.stringify(next.drafts));
    } catch {}
    try {
      sessionStorage.setItem("daneel-query", next.query);
    } catch {}
  };
  const view = () => props.view ?? "chat";
  const [backdrop, setBackdrop] = createSignal(false);
  const [recipeStatus, setRecipeStatus] = createSignal("");
  let menu!: HTMLButtonElement;
  let newChat!: HTMLButtonElement;
  let side!: HTMLElement;
  let prompt!: HTMLTextAreaElement;
  let log!: HTMLDivElement;
  let backdropTimer: ReturnType<typeof setTimeout> | undefined;

  const applyTheme = (theme: Theme) => {
    document.documentElement.dataset.theme = theme;
    dispatch({ type: "theme", theme });
  };
  const openDrawer = () => {
    dispatch({ type: "menu" });
    setBackdrop(true);
    queueMicrotask(() => newChat?.focus());
  };
  const closeDrawer = () => {
    if (!state.menuOpen) return;
    dispatch({ type: "close-menu" });
    backdropTimer = setTimeout(() => setBackdrop(false), 240);
    queueMicrotask(() => menu?.focus());
  };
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
    try {
      const drafts = localStorage.getItem("daneel-drafts");
      if (drafts) setState("drafts", JSON.parse(drafts));
    } catch {}
    try {
      const query = sessionStorage.getItem("daneel-query");
      if (query) setState("query", query);
    } catch {}
    if (prompt) prompt.value = state.query;
    void listRecipes().then((recipes) => dispatch({ type: "recipes-loaded", recipes }));
    dispatch({ type: "view", view: view() });
    if (props.threadId) dispatch({ type: "open-chat", id: props.threadId });
    applyTheme(preferredTheme());
    const unbind = bindDrawerInput({
      isOpen: () => state.menuOpen,
      open: openDrawer,
      close: closeDrawer,
      panel: () => side,
    });
    onCleanup(() => {
      unbind();
      if (backdropTimer) clearTimeout(backdropTimer);
    });
  });
  onMount(() => {
    const node = log;
    if (node) node.scrollTop = node.scrollHeight;
  });

  return {
    state,
    view,
    backdrop,
    recipeStatus,
    setRecipeStatus,
    applyTheme,
    openDrawer,
    closeDrawer,
    goChat,
    startNew,
    visitChat,
    attachFile: file,
    dispatch,
    nextSequence: () => (sequence += 1),
    refs: {
      menu: (element: HTMLButtonElement) => (menu = element),
      newChat: (element: HTMLButtonElement) => (newChat = element),
      side: (element: HTMLElement) => (side = element),
      prompt: (element: HTMLTextAreaElement) => (prompt = element),
      log: (element: HTMLDivElement) => (log = element),
    },
  };
}
