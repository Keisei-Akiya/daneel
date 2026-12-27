import { Link } from "@void/solid";
import { MessageSquarePlus, Settings } from "lucide-solid";
import { For, type JSX } from "solid-js";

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
      aria-hidden={!props.open}
      inert={!props.open}
    >
      <div class="brand">{props.brand}</div>
      <div class="nav">
        <For each={props.items}>
          {(item) => (
            <Link
              href={item.href}
              preserveState
              class={`nav-link${item.current ? " current" : ""}`}
              aria-current={item.current ? "page" : undefined}
              onClick={props.onNavigate}
            >
              {item.label}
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
          <MessageSquarePlus size={20} aria-hidden="true" />
        </button>
        <Link
          href={props.settings.href}
          preserveState
          class="settings-button"
          aria-label={props.settings.label}
          aria-current={props.settings.current ? "page" : undefined}
          onClick={props.onNavigate}
        >
          <Settings size={20} aria-hidden="true" />
        </Link>
      </div>
    </nav>
  );
}
