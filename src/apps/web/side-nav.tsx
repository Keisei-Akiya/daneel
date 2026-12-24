import { Link } from "@void/solid";
import { MessageSquarePlus, Settings } from "lucide-solid";
import type { JSX } from "solid-js";
import type { View } from "@/modules/thread/client";

export function SideNav(props: {
  ref: (element: HTMLElement) => void;
  newChatRef: (element: HTMLButtonElement) => void;
  open: boolean;
  view: View;
  threads: JSX.Element;
  onNavigate: () => void;
  onNewChat: () => void;
}) {
  return (
    <nav
      ref={props.ref}
      class={`side${props.open ? " open" : ""}`}
      id="side"
      aria-label="メインメニュー"
      aria-hidden={!props.open}
      inert={!props.open}
    >
      <div class="brand">Daneel</div>
      <div class="nav">
        <Link
          href="/"
          preserveState
          class={`nav-link${props.view === "chat" ? " current" : ""}`}
          aria-current={props.view === "chat" ? "page" : undefined}
          onClick={props.onNavigate}
        >
          チャット
        </Link>
        <Link
          href="/history"
          preserveState
          class={`nav-link${props.view === "history" ? " current" : ""}`}
          aria-current={props.view === "history" ? "page" : undefined}
          onClick={props.onNavigate}
        >
          履歴
        </Link>
      </div>
      <h3>最近</h3>
      {props.threads}
      <div class="side-foot">
        <button
          ref={props.newChatRef}
          class="new-chat"
          type="button"
          aria-label="新しいチャット"
          onClick={props.onNewChat}
        >
          <MessageSquarePlus size={20} aria-hidden="true" />
        </button>
        <Link
          href="/settings"
          preserveState
          class="settings-button"
          aria-label="設定"
          aria-current={props.view === "settings" ? "page" : undefined}
          onClick={props.onNavigate}
        >
          <Settings size={20} aria-hidden="true" />
        </Link>
      </div>
    </nav>
  );
}
