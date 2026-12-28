import type { JSX } from "@solidjs/web";
import { Link } from "@tanstack/solid-router";
import { For } from "solid-js";
import { NewChatIcon, SettingsIcon } from "@/platform/ui/icons";

type NavItem = { href: string; label: string; current: boolean };

export function SideNav(props: {
  ref: (element: HTMLElement) => void;
  actionRef: (element: HTMLButtonElement) => void;
  open: boolean;
  brand: string;
  items: readonly NavItem[];
  listTitle: string;
  list: JSX.Element;
  actionLabel: string;
  settings: NavItem;
  onAction: () => void;
  onNavigate: () => void;
}) {
  return (
    <nav
      ref={(element) => props.ref(element)}
      class={`side${props.open ? " open" : ""}`}
      id="side"
      aria-label="メインメニュー"
      aria-hidden={props.open ? "false" : "true"}
      inert={!props.open}
    >
      <div class="brand">{props.brand}</div>
      <div class="nav">
        <For each={props.items} keyed={false}>
          {(item) => (
            <Link
              to={item().href}
              class={`nav-link${item().current ? " current" : ""}`}
              aria-current={item().current ? "page" : undefined}
              onClick={props.onNavigate}
            >
              {item().label}
            </Link>
          )}
        </For>
      </div>
      <h3>{props.listTitle}</h3>
      {props.list}
      <div class="side-foot">
        <button
          ref={(element) => props.actionRef(element)}
          class="new-chat"
          type="button"
          aria-label={props.actionLabel}
          onClick={props.onAction}
        >
          <NewChatIcon size={20} />
        </button>
        <Link
          to={props.settings.href}
          class="settings-button"
          aria-label={props.settings.label}
          aria-current={props.settings.current ? "page" : undefined}
          onClick={props.onNavigate}
        >
          <SettingsIcon size={20} />
        </Link>
      </div>
    </nav>
  );
}
