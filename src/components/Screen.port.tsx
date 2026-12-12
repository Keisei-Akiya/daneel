import type { Field } from "@/frontend/domains/plugin/cores/plugin";
import type { Message } from "@/frontend/domains/thread/cores/message";
import { Link, useNavigate } from "@tanstack/solid-router";
import { ChevronRight, Menu as MenuIcon, Plus, Send, Settings, X } from "lucide-solid";
import { createSignal, For, onCleanup, onSettled, Show, createStore } from "solid-js";
import { tv } from "tailwind-variants";
import {
  currentMessages,
  initialState,
  transition,
  type State,
  type View,
} from "@/frontend/domains/chat/cores/chat";
import { PLUGINS, pluginById } from "@/frontend/domains/plugin/cores/plugin";
import { titleFor } from "@/frontend/domains/thread/cores/message";

const [state, setState] = createStore<State>(initialState());
let sequence = 0;
const dispatch = (event: Parameters<typeof transition>[1]) =>
  setState(() => transition(state, event));
const roleClass = tv({ base: "msg", variants: { role: { user: "user", assistant: "assistant" } } });
const navClass = tv({ base: "nav-link", variants: { current: { true: "current", false: "" } } });

export function Screen(props: { view: View; threadId?: string }) {
  const navigate = useNavigate();
  const [menu, setMenu] = createSignal<HTMLButtonElement>();
  const [newChat, setNewChat] = createSignal<HTMLButtonElement>();
  const [side, setSide] = createSignal<HTMLElement>();
  const [prompt, setPrompt] = createSignal<HTMLTextAreaElement>();
  const [log, setLog] = createSignal<HTMLDivElement>();
  const [backdrop, setBackdrop] = createSignal(false);
  let backdropTimer: ReturnType<typeof setTimeout> | undefined;
  onSettled(() => {
    dispatch({ type: "view", view: props.view });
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
          ...(side()?.querySelectorAll<HTMLElement>(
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
  const applyTheme = (theme: "light" | "dark") => {
    document.documentElement.dataset.theme = theme;
    dispatch({ type: "theme", theme });
  };
  const openDrawer = () => {
    dispatch({ type: "menu" });
    setBackdrop(true);
    queueMicrotask(() => newChat()?.focus());
  };
  const closeDrawer = () => {
    if (!state.menuOpen) return;
    dispatch({ type: "close-menu" });
    backdropTimer = setTimeout(() => setBackdrop(false), 240);
    queueMicrotask(() => menu()?.focus());
  };
  const openChat = (id: string) => {
    dispatch({ type: "open-chat", id });
    void navigate({ to: "/chat/$id", params: { id } });
    closeDrawer();
  };
  const startNew = () => {
    dispatch({ type: "new-chat" });
    void navigate({ to: "/" });
    closeDrawer();
  };
  const onField = (id: string, value: string, type: string) =>
    dispatch({ type: "field", id, value: type === "number" ? Number(value) : value });
  const onInput = () => {
    const value = prompt()?.value ?? "";
    dispatch({
      type: "query",
      value,
      suggestOpen: (value.trim().split(/\s+/).at(-1) ?? "").startsWith("/"),
    });
  };
  const send = (event: SubmitEvent) => {
    event.preventDefault();
    const text = prompt()?.value ?? "";
    if (!text.trim() && !state.pluginId) return;
    if (/^\/image\b/i.test(text.trim()) && !/^\/image\s+name\s*:\s*.+$/i.test(text.trim())) return;
    sequence += 1;
    dispatch({ type: "send", text, sequence });
    const input = prompt();
    if (input) input.value = "";
    const id = state.activeId ?? `chat-${sequence}`;
    void navigate({ to: "/chat/$id", params: { id } });
  };
  const choosePlugin = (id: string) => {
    const input = prompt();
    if (input)
      input.value = input.value
        .replace(new RegExp("(?:^|\\\\s)/(?:image|research)\\\\s*$"), " ")
        .trimStart();
    dispatch({ type: "select-plugin", id });
    input?.focus();
  };
  const suggestion = (action: string, value?: string) => {
    const input = prompt();
    if (!input) return;
    if (action === "plugin") {
      choosePlugin(value ?? "");
      return;
    }
    input.value =
      action === "complete-image"
        ? "/image name:"
        : action === "example"
          ? `/image name:${value}`
          : `/${value}`;
    input.focus();
    dispatch({ type: "query", value: input.value, suggestOpen: action !== "example" });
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
  onSettled(() => {
    const node = log();
    if (node) node.scrollTop = node.scrollHeight;
  });
  return (
    <div class="app">
      <nav
        ref={setSide}
        class={{ side: true, open: state.menuOpen }}
        id="side"
        aria-label="メインメニュー"
        aria-hidden={!state.menuOpen}
        inert={!state.menuOpen}
      >
        <div class="brand">
          Daneel <small>デモ</small>
        </div>
        <button ref={setNewChat} class="new-chat" onClick={startNew}>
          <Plus size={18} aria-hidden="true" /> 新しいチャット
        </button>
        <div class="nav">
          <Link
            to="/"
            class={navClass({ current: props.view === "chat" })}
            aria-current={props.view === "chat" ? "page" : undefined}
            onClick={closeDrawer}
          >
            チャット
          </Link>
          <Link
            to="/history"
            class={navClass({ current: props.view === "history" })}
            aria-current={props.view === "history" ? "page" : undefined}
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
                onClick={() => openChat(id)}
              >
                {titleFor(messages)}
              </button>
            )}
          </For>
        </div>
        <div class="side-foot">
          <Link
            to="/settings"
            class="settings-button"
            aria-current={props.view === "settings" ? "page" : undefined}
            onClick={closeDrawer}
          >
            <Settings size={18} aria-hidden="true" /> 設定
          </Link>
        </div>
      </nav>
      <Show when={backdrop()}>
        <button
          class={{ "drawer-backdrop": true, open: state.menuOpen }}
          aria-hidden={!state.menuOpen}
          tabIndex={-1}
          aria-label="メニューを閉じる"
          onClick={closeDrawer}
        />
      </Show>
      <button
        ref={setMenu}
        class="menu-btn"
        aria-controls="side"
        aria-expanded={state.menuOpen}
        aria-label={state.menuOpen ? "メニューを閉じる" : "メニューを開く"}
        onClick={() => (state.menuOpen ? closeDrawer() : openDrawer())}
      >
        <MenuIcon size={24} aria-hidden="true" />
      </button>
      <main class="main">
        <Show when={props.view === "chat"}>
          <section class="view on">
            <div class="log" ref={setLog}>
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
                  ref={setPrompt}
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
                <PluginFields onField={onField} />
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
                    <SelectedPlugin />
                  </div>
                  <button class="send icon-btn" aria-label="送信" type="submit">
                    <Send size={18} aria-hidden="true" />
                  </button>
                </div>
              </form>
            </div>
          </section>
        </Show>
        <Show when={props.view === "history"}>
          <HistoryList onOpen={openChat} />
        </Show>
        <Show when={props.view === "settings"}>
          <SettingsPanel
            theme={state.theme}
            onTheme={(theme) => {
              applyTheme(theme);
              try {
                localStorage.setItem("daneel-theme", theme);
              } catch {}
            }}
          />
        </Show>
      </main>
    </div>
  );
}
function PluginFields(props: { onField: (id: string, value: string, type: string) => void }) {
  return (
    <div class="plugin-fields">
      <For each={pluginById(state.pluginId)?.fields ?? []}>
        {(field) => (
          <FieldInput
            field={field}
            value={state.fieldValues[field.id] ?? field.value}
            onField={props.onField}
          />
        )}
      </For>
    </div>
  );
}
function FieldInput(props: {
  field: Field;
  value: string | number;
  onField: (id: string, value: string, type: string) => void;
}) {
  const field = props.field;
  if (field.type === "select") {
    return (
      <label class="field">
        {field.label}
        <select
          value={props.value}
          onChange={(e) => props.onField(field.id, e.currentTarget.value, "select")}
        >
          <For each={field.options}>{(option) => <option>{option}</option>}</For>
        </select>
      </label>
    );
  }
  return (
    <label class="field">
      {field.label}
      <input
        type={field.type}
        value={props.value}
        placeholder={field.type === "text" ? field.placeholder : undefined}
        min={field.type === "number" ? field.min : undefined}
        max={field.type === "number" ? field.max : undefined}
        onChange={(e) => props.onField(field.id, e.currentTarget.value, e.currentTarget.type)}
      />
    </label>
  );
}
function SelectedPlugin() {
  return (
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
  );
}
function MessageView(props: {
  message: Message;
  index: number;
  onFile: (index: number, file: File) => void;
}) {
  return (
    <div class={roleClass({ role: props.message.role })}>
      <Show
        when={props.message.role === "user"}
        fallback={
          <MessageResult
            message={props.message as Exclude<Message, { role: "user" }>}
            index={props.index}
            onFile={props.onFile}
          />
        }
      >
        <p>{(props.message as Extract<Message, { role: "user" }>).text}</p>
      </Show>
    </div>
  );
}
function MessageResult(props: {
  message: Exclude<Message, { role: "user" }>;
  index: number;
  onFile: (index: number, file: File) => void;
}) {
  return (
    <Show
      when={props.message.kind === "text"}
      fallback={
        <Show
          when={props.message.kind === "image-input"}
          fallback={
            <ResearchResult message={props.message as Extract<Message, { kind: "research" }>} />
          }
        >
          <ImageResult
            message={props.message as Extract<Message, { kind: "image-input" }>}
            index={props.index}
            onFile={props.onFile}
          />
        </Show>
      }
    >
      <p>{(props.message as Extract<Message, { kind: "text" }>).text}</p>
    </Show>
  );
}
function ImageResult(props: {
  message: Extract<Message, { kind: "image-input" }>;
  index: number;
  onFile: (index: number, file: File) => void;
}) {
  return (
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
  );
}
function ResearchResult(props: { message: Extract<Message, { kind: "research" }> }) {
  return (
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
  );
}
function HistoryList(props: { onOpen: (id: string) => void }) {
  const entries = () => Object.entries(state.drafts).reverse();
  return (
    <section class="view on">
      <div class="history">
        <div class="history-inner">
          <h1>履歴</h1>
          <p>過去のチャット</p>
          <div class="history-list">
            <Show when={entries().length} fallback={<div class="empty">履歴なし</div>}>
              <For each={entries()}>
                {([id, messages]) => (
                  <button class="history-item" onClick={() => props.onOpen(id)}>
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
  );
}
function SettingsPanel(props: {
  theme: "light" | "dark";
  onTheme: (theme: "light" | "dark") => void;
}) {
  return (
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
                    checked={props.theme === item.value}
                    onChange={() => props.onTheme(item.value)}
                  />
                  <span>{item.label}</span>
                </label>
              )}
            </For>
          </fieldset>
        </div>
      </div>
    </section>
  );
}
