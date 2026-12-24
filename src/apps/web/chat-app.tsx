import { useRouter } from "@void/solid";
import { Menu as MenuIcon, X } from "lucide-solid";
import { createSignal, onCleanup, onMount, Show } from "solid-js";
import { createStore } from "solid-js/store";
import { listRecipes } from "@/modules/imagine/client";
import { RecipeUpload } from "@/modules/imagine/ui";
import {
  currentMessages,
  initialState,
  transition,
  type State,
  type View,
} from "@/modules/thread/client";
import { Composer, HistoryView, MessageList, RecentThreads } from "@/modules/thread/ui";
import { bindDrawerInput } from "./drawer-input";
import { SettingsView } from "./settings-view";
import { SideNav } from "./side-nav";
import { preferredTheme, rememberTheme, type Theme } from "./theme";

export function ChatApp(props: { renderedAt?: Date; view?: View; threadId?: string }) {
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

  return (
    <div class="app">
      <SideNav
        ref={(element) => (side = element)}
        newChatRef={(element) => (newChat = element)}
        open={state.menuOpen}
        view={view()}
        threads={<RecentThreads drafts={state.drafts} activeId={state.activeId} onOpen={goChat} />}
        onNavigate={closeDrawer}
        onNewChat={startNew}
      />
      <Show when={backdrop()}>
        <button
          class={`drawer-backdrop${state.menuOpen ? " open" : ""}`}
          aria-hidden={!state.menuOpen}
          tabIndex={-1}
          aria-label="メニューを閉じる"
          onClick={closeDrawer}
        />
      </Show>
      <button
        ref={(element) => (menu = element)}
        class={`menu-btn${state.menuOpen ? " open" : ""}`}
        aria-controls="side"
        aria-expanded={state.menuOpen}
        aria-label={state.menuOpen ? "メニューを閉じる" : "メニューを開く"}
        onClick={() => (state.menuOpen ? closeDrawer() : openDrawer())}
      >
        {state.menuOpen ? (
          <X size={24} aria-hidden="true" />
        ) : (
          <MenuIcon size={24} aria-hidden="true" />
        )}
      </button>
      <main class="main">
        <Show when={view() === "chat"}>
          <section class="view on">
            <MessageList
              ref={(element) => (log = element)}
              messages={currentMessages(state)}
              onFile={file}
            />
            <Composer
              ref={(element) => (prompt = element)}
              state={state}
              dispatch={dispatch}
              nextSequence={() => (sequence += 1)}
              onSent={visitChat}
            />
          </section>
        </Show>
        <Show when={view() === "history"}>
          <HistoryView drafts={state.drafts} onOpen={goChat} />
        </Show>
        <Show when={view() === "settings"}>
          <SettingsView
            theme={state.theme}
            onTheme={(theme) => {
              applyTheme(theme);
              rememberTheme(theme);
            }}
          >
            <RecipeUpload status={recipeStatus()} onStatus={setRecipeStatus} />
          </SettingsView>
        </Show>
      </main>
      <span class="sr-only" data-testid="rendered-at">
        {props.renderedAt?.toISOString()}
      </span>
    </div>
  );
}
