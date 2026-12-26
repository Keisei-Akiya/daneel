import { Menu as MenuIcon, X } from "lucide-solid";
import { Show, type JSX } from "solid-js";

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
          aria-hidden={!props.open}
          tabIndex={-1}
          aria-label="メニューを閉じる"
          onClick={props.onClose}
        />
      </Show>
      <button
        ref={(element) => props.menuRef(element)}
        class={`menu-btn${props.open ? " open" : ""}`}
        aria-controls="side"
        aria-expanded={props.open}
        aria-label={props.open ? "メニューを閉じる" : "メニューを開く"}
        onClick={() => (props.open ? props.onClose() : props.onOpen())}
      >
        {props.open ? (
          <X size={24} aria-hidden="true" />
        ) : (
          <MenuIcon size={24} aria-hidden="true" />
        )}
      </button>
      <main class="main">{props.children}</main>
      {props.footer}
    </div>
  );
}
