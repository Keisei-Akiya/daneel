import type { JSX } from "@solidjs/web";
import { Show } from "solid-js";
import { MenuIcon, XIcon } from "@/platform/ui/icons";

export function AppLayout(props: {
  sidebar: JSX.Element;
  children: JSX.Element;
  footer: JSX.Element;
  backdrop: boolean;
  open: boolean;
  menuRef: (element: HTMLButtonElement) => void;
  onClose: () => void;
  onOpen: () => void;
}) {
  return (
    <div class="app">
      {props.sidebar}
      <Show when={props.backdrop}>
        <button
          class={`drawer-backdrop${props.open ? " open" : ""}`}
          aria-hidden={props.open ? "false" : "true"}
          tabindex={-1}
          aria-label="メニューを閉じる"
          onClick={props.onClose}
        />
      </Show>
      <button
        ref={(element) => props.menuRef(element)}
        class={`menu-btn${props.open ? " open" : ""}`}
        aria-controls="side"
        aria-expanded={props.open ? "true" : "false"}
        aria-label={props.open ? "メニューを閉じる" : "メニューを開く"}
        onClick={() => (props.open ? props.onClose() : props.onOpen())}
      >
        {props.open ? <XIcon size={24} /> : <MenuIcon size={24} />}
      </button>
      <main class="main">
        {props.children}
        {props.footer}
      </main>
    </div>
  );
}
