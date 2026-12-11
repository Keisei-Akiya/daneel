import type { Message } from "@/frontend/domains/thread/cores/message";
import type { RecipeListItem } from "@/shared/contracts/recipe";
import { Link, useRouter } from "@void/solid";
import {
  ChevronRight,
  Menu as MenuIcon,
  MessageSquarePlus,
  Plus,
  Send,
  Settings,
  X,
} from "lucide-solid";
import { createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { createStore } from "solid-js/store";
import {
  currentMessages,
  initialState,
  PLUGINS,
  pluginById,
  titleFor,
  transition,
  type State,
  type View,
} from "@/frontend/domains/chat/cores/chat";
import type { Props } from "./index.server";
import "@/styles.css";

export default function IndexPage(props: Props & { view?: View; threadId?: string }) {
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

  const applyTheme = (theme: "light" | "dark") => {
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
  const goChat = (id: string) => {
    dispatch({ type: "open-chat", id });
    void router.visit(`/chat/${encodeURIComponent(id)}`, { preserveState: true });
  };
  const startNew = () => {
    dispatch({ type: "new-chat" });
    void router.visit("/", { preserveState: true });
  };
  const onField = (id: string, value: string, type: string) =>
    dispatch({ type: "field", id, value: type === "number" ? Number(value) : value });
  const onInput = () => {
    const value = prompt?.value ?? "";
    dispatch({
      type: "query",
      value,
      suggestOpen: (value.trim().split(/\s+/).at(-1) ?? "").startsWith("/"),
    });
  };
  const send = (event: SubmitEvent) => {
    event.preventDefault();
    const text = prompt?.value ?? "";
    if (!text.trim() && !state.pluginId) return;
    if (/^\/image\b/i.test(text.trim()) && !/^\/image\s+name\s*:\s*.+$/i.test(text.trim())) return;
    sequence += 1;
    dispatch({ type: "send", text, sequence });
    if (prompt) prompt.value = "";
    const id = state.activeId ?? `chat-${sequence}`;
    void router.visit(`/chat/${encodeURIComponent(id)}`, { preserveState: true });
  };
  const choosePlugin = (id: string) => {
    const input = prompt;
    if (input)
      input.value = input.value.replace(/(?:^|\s)\/(?:image|research)\s*$/, " ").trimStart();
    dispatch({ type: "select-plugin", id });
    input?.focus();
  };
  const suggestion = (action: string, value?: string) => {
    if (!prompt) return;
    if (action === "plugin") {
      choosePlugin(value ?? "");
      return;
    }
    prompt.value =
      action === "complete-image"
        ? "/image name:"
        : action === "example"
          ? `/image name:${value}`
          : `/${value}`;
    prompt.focus();
    dispatch({ type: "query", value: prompt.value, suggestOpen: action !== "example" });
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
    void fetch("/api/recipes")
      .then((res) => (res.ok ? res.json() : { recipes: [] }))
      .then((json: { recipes: RecipeListItem[] }) =>
        dispatch({ type: "recipes-loaded", recipes: json.recipes }),
      )
      .catch(() => {});
    dispatch({ type: "view", view: view() });
    if (props.threadId) dispatch({ type: "open-chat", id: props.threadId });
    try {
      const saved = localStorage.getItem("daneel-theme");
      applyTheme(
        saved === "dark" || saved === "light"
          ? saved
          : matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light",
      );
    } catch {
      applyTheme("light");
    }
    const keydown = (event: KeyboardEvent) => {
      if (!state.menuOpen) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeDrawer();
        return;
      }
      if (event.key === "Tab") {
        const items = [
          ...(side?.querySelectorAll<HTMLElement>(
            'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])',
          ) ?? []),
        ].filter((el) => !el.hidden);
        if (event.shiftKey && document.activeElement === items[0]) {
          event.preventDefault();
          items.at(-1)?.focus();
        } else if (!event.shiftKey && document.activeElement === items.at(-1)) {
          event.preventDefault();
          items[0]?.focus();
        }
      }
    };
    let touch: { x: number; y: number; inside: boolean } | undefined;
    const touchstart = (event: TouchEvent) => {
      const t = event.changedTouches[0];
      touch = {
        x: t.clientX,
        y: t.clientY,
        inside: (event.target as Element).closest("#side") !== null,
      };
    };
    const touchend = (event: TouchEvent) => {
      if (!touch) return;
      const start = touch;
      touch = undefined;
      const t = event.changedTouches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      if (!state.menuOpen && start.x <= 24 && dx > 0) openDrawer();
      else if (state.menuOpen && start.inside && dx < 0) closeDrawer();
    };
    document.addEventListener("keydown", keydown);
    document.addEventListener("touchstart", touchstart, { passive: true });
    document.addEventListener("touchend", touchend, { passive: true });
    onCleanup(() => {
      document.removeEventListener("keydown", keydown);
      document.removeEventListener("touchstart", touchstart);
      document.removeEventListener("touchend", touchend);
      if (backdropTimer) clearTimeout(backdropTimer);
    });
  });
  onMount(() => {
    const node = log;
    if (node) node.scrollTop = node.scrollHeight;
  });

  return (
    <div class="app">
      <nav
        ref={(element) => (side = element)}
        class={`side${state.menuOpen ? " open" : ""}`}
        id="side"
        aria-label="メインメニュー"
        aria-hidden={!state.menuOpen}
        inert={!state.menuOpen}
      >
        <div class="brand">Daneel</div>
        <div class="nav">
          <Link
            href="/"
            preserveState
            class={`nav-link${view() === "chat" ? " current" : ""}`}
            aria-current={view() === "chat" ? "page" : undefined}
            onClick={closeDrawer}
          >
            チャット
          </Link>
          <Link
            href="/history"
            preserveState
            class={`nav-link${view() === "history" ? " current" : ""}`}
            aria-current={view() === "history" ? "page" : undefined}
            onClick={closeDrawer}
          >
            履歴
          </Link>
        </div>
        <h3>最近</h3>
        <div class="threads">
          <For each={Object.entries(state.drafts).reverse()}>
            {([id, messages]) => (
              <button
                class="thread"
                aria-current={id === state.activeId ? "true" : undefined}
                onClick={() => goChat(id)}
              >
                {titleFor(messages)}
              </button>
            )}
          </For>
        </div>
        <div class="side-foot">
          <button
            ref={(element) => (newChat = element)}
            class="new-chat"
            type="button"
            aria-label="新しいチャット"
            onClick={startNew}
          >
            <MessageSquarePlus size={20} aria-hidden="true" />
          </button>
          <Link
            href="/settings"
            preserveState
            class="settings-button"
            aria-label="設定"
            aria-current={view() === "settings" ? "page" : undefined}
            onClick={closeDrawer}
          >
            <Settings size={20} aria-hidden="true" />
          </Link>
        </div>
      </nav>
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
            <div class="log" ref={(element) => (log = element)}>
              <div class="log-inner">
                <Show
                  when={currentMessages(state).length}
                  fallback={
                    <div class="empty">
                      <h1>何でも聞いてください。</h1>
                    </div>
                  }
                >
                  <For each={currentMessages(state)}>
                    {(message, index) => (
                      <MessageView message={message} index={index()} onFile={file} />
                    )}
                  </For>
                </Show>
              </div>
            </div>
            <div class="composer-wrap">
              <form class="composer" onSubmit={send} autocomplete="off">
                <Show when={state.suggestOpen}>
                  <div class="suggestions">
                    <p>機能</p>
                    <For each={PLUGINS}>
                      {(plugin) => (
                        <button
                          type="button"
                          class="suggestion"
                          onClick={() => suggestion("plugin", plugin.id)}
                        >
                          {plugin.name} <small>{plugin.slash}</small>
                        </button>
                      )}
                    </For>
                    <button
                      type="button"
                      class="suggestion"
                      onClick={() => suggestion("complete-image")}
                    >
                      /image name:
                    </button>
                    <For each={["旅行の写真", "レシート", "料理の写真"]}>
                      {(name) => (
                        <button
                          type="button"
                          class="suggestion"
                          onClick={() => suggestion("example", name)}
                        >
                          {name}
                        </button>
                      )}
                    </For>
                  </div>
                </Show>
                <textarea
                  ref={(element) => (prompt = element)}
                  rows={2}
                  placeholder="メッセージ"
                  aria-label="メッセージ"
                  onInput={onInput}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") dispatch({ type: "suggestions", open: false });
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      event.currentTarget.form?.requestSubmit();
                    }
                  }}
                />
                <div class="plugin-fields">
                  <For each={pluginById(state.pluginId)?.fields ?? []}>
                    {(field) => (
                      <label class="field">
                        {field.label}
                        {field.type === "select" ? (
                          <select
                            value={state.fieldValues[field.id] ?? field.value}
                            onChange={(e) => onField(field.id, e.currentTarget.value, "select")}
                          >
                            <For each={field.options}>{(option) => <option>{option}</option>}</For>
                          </select>
                        ) : (
                          <input
                            type={field.type}
                            value={state.fieldValues[field.id] ?? field.value}
                            placeholder={field.type === "text" ? field.placeholder : undefined}
                            min={field.type === "number" ? field.min : undefined}
                            max={field.type === "number" ? field.max : undefined}
                            onChange={(e) =>
                              onField(field.id, e.currentTarget.value, e.currentTarget.type)
                            }
                          />
                        )}
                      </label>
                    )}
                  </For>
                </div>
                <div class="composer-foot">
                  <div class="left-tools">
                    <button
                      type="button"
                      class="icon-btn"
                      aria-label="機能を選択"
                      onClick={() => dispatch({ type: "suggestions", open: !state.suggestOpen })}
                    >
                      <Plus size={18} aria-hidden="true" />
                    </button>
                    <select
                      class="recipe-select"
                      aria-label="Recipe"
                      value={state.recipeName ?? ""}
                      onChange={(e) =>
                        e.currentTarget.value
                          ? dispatch({ type: "select-recipe", name: e.currentTarget.value })
                          : dispatch({ type: "deselect-recipe" })
                      }
                    >
                      <option value="">Recipe なし</option>
                      <For each={state.recipes}>
                        {(recipe) => (
                          <option
                            value={recipe.name}
                            disabled={recipe.validation === 0}
                            title={recipe.validation === 0 ? recipe.error : undefined}
                          >
                            {recipe.validation === 0 ? `${recipe.name}（使用不可）` : recipe.name}
                          </option>
                        )}
                      </For>
                    </select>
                    <Show when={pluginById(state.pluginId)}>
                      {(plugin) => (
                        <span class="plugin-pill">
                          {plugin().name}
                          <button
                            type="button"
                            aria-label="機能を解除"
                            onClick={() => dispatch({ type: "deselect-plugin" })}
                          >
                            <X size={14} aria-hidden="true" />
                          </button>
                        </span>
                      )}
                    </Show>
                  </div>
                  <button class="send icon-btn" aria-label="送信" type="submit">
                    <Send size={18} aria-hidden="true" />
                  </button>
                </div>
              </form>
            </div>
          </section>
        </Show>
        <Show when={view() === "history"}>
          <section class="view on">
            <div class="history">
              <div class="history-inner">
                <h1>履歴</h1>
                <p>過去のチャット</p>
                <div class="history-list">
                  <Show
                    when={Object.keys(state.drafts).length}
                    fallback={<div class="empty">履歴なし</div>}
                  >
                    <For each={Object.entries(state.drafts).reverse()}>
                      {([id, messages]) => (
                        <button class="history-item" onClick={() => goChat(id)}>
                          <span class="history-copy">
                            <strong>{titleFor(messages)}</strong>
                          </span>
                          <span class="arrow">
                            <ChevronRight size={18} aria-hidden="true" />
                          </span>
                        </button>
                      )}
                    </For>
                  </Show>
                </div>
              </div>
            </div>
          </section>
        </Show>
        <Show when={view() === "settings"}>
          <section class="view on">
            <div class="settings">
              <div class="settings-inner">
                <h1>設定</h1>
                <p class="settings-intro">テーマ</p>
                <fieldset class="theme-options" aria-label="テーマ">
                  <For
                    each={
                      [
                        { value: "light", label: "Solarized Light" },
                        { value: "dark", label: "Solarized Dark" },
                      ] as const
                    }
                  >
                    {(item) => (
                      <label class="theme-option">
                        <input
                          type="radio"
                          name="theme"
                          value={item.value}
                          checked={state.theme === item.value}
                          onChange={() => {
                            applyTheme(item.value);
                            try {
                              localStorage.setItem("daneel-theme", item.value);
                            } catch {}
                          }}
                        />
                        <span>{item.label}</span>
                      </label>
                    )}
                  </For>
                </fieldset>
                <p class="settings-intro">Recipe</p>
                <input
                  type="file"
                  accept="application/json,.json"
                  aria-label="Recipe JSON"
                  onChange={async (e) => {
                    const input = e.currentTarget;
                    const file = input.files?.[0];
                    if (!file) return;
                    setRecipeStatus("送信中");
                    const res = await fetch("/api/recipes", {
                      method: "PUT",
                      headers: { "content-type": "application/json" },
                      body: await file.text(),
                    }).catch(() => null);
                    type RecipePutResponse = { name?: string; issues?: string[]; error?: string };
                    const json = (
                      res ? await res.json().catch(() => ({})) : {}
                    ) as RecipePutResponse;
                    setRecipeStatus(
                      res?.ok
                        ? `登録しました: ${json.name}`
                        : `失敗: ${(json.issues ?? [json.error ?? "通信エラー"]).join(" / ")}`,
                    );
                    input.value = "";
                  }}
                />
                <p role="status">{recipeStatus()}</p>
              </div>
            </div>
          </section>
        </Show>
      </main>
      <span class="sr-only" data-testid="rendered-at">
        {props.renderedAt?.toISOString()}
      </span>
    </div>
  );
}
function MessageView(props: {
  message: Message;
  index: number;
  onFile: (index: number, file: File) => void;
}) {
  if (props.message.role === "user")
    return (
      <div class="msg user">
        <p>{props.message.text}</p>
      </div>
    );
  if (props.message.kind === "text")
    return (
      <div class="msg assistant">
        <p>{props.message.text}</p>
      </div>
    );
  if (props.message.kind === "research")
    return (
      <div class="msg assistant">
        <div class="plugin-result">
          <div class="result-head">
            Web検索 <span class="result-label">デモ</span>
          </div>
          <p>「{props.message.text}」の調査例</p>
          <ul class="result-list">
            <li>背景と主な論点を整理しました。</li>
            <li>情報の新しさと出典を確認します。</li>
            <li>気になる論点を指定すると、さらに絞り込めます。</li>
          </ul>
          <span class="result-note">検索サービスには接続しません。</span>
        </div>
      </div>
    );
  return (
    <div class="msg assistant">
      <div class="plugin-result image-input-card">
        <div class="result-head">
          {props.message.name}
          <span class="result-label">画像デモ</span>
        </div>
        <label class="file-pick">
          画像を選択
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              const selected = e.currentTarget.files?.[0];
              if (selected) props.onFile(props.index, selected);
            }}
          />
        </label>
        <Show when={props.message.previewUrl}>
          <img class="local-preview" src={props.message.previewUrl} alt={props.message.name} />
        </Show>
        <span class="result-note">この画面内でプレビューします。送信しません。</span>
        <Show when={props.message.fileName}>
          <span class="result-note">選択: {props.message.fileName}</span>
        </Show>
      </div>
    </div>
  );
}
