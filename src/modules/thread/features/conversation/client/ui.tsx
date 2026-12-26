import { AppLayout } from "@/platform/ui/app-layout";
import { Show, type Component } from "solid-js";
import { RecipeUpload } from "@/modules/imagine/client";
import { currentMessages, type View } from "./state";
import { createConversationStore } from "./store";
import { Composer } from "./composer";
import { MessageList } from "./message-list";
import { Navigation } from "./navigation";
import type { Drafts } from "@/modules/thread/domain";
import { SettingsView } from "./settings-view";
import { rememberTheme } from "@/platform/ui/theme";

export type ConversationRouteProps = { renderedAt?: Date; view?: View; threadId?: string };

export function Conversation(
  props: ConversationRouteProps & {
    history: Component<{ drafts: Drafts; onOpen: (id: string) => void }>;
    recent: Component<{
      drafts: Drafts;
      activeId: string | null | undefined;
      onOpen: (id: string) => void;
    }>;
  },
) {
  const vm = createConversationStore(props);
  return (
    <AppLayout
      sidebar={
        <Navigation
          ref={vm.refs.side}
          newChatRef={vm.refs.newChat}
          open={vm.state.menuOpen}
          view={vm.view()}
          threads={
            <props.recent
              drafts={vm.state.drafts}
              activeId={vm.state.activeId}
              onOpen={vm.goChat}
            />
          }
          onNavigate={vm.closeDrawer}
          onNewChat={vm.startNew}
        />
      }
      footer={
        <span class="sr-only" data-testid="rendered-at">
          {props.renderedAt?.toISOString()}
        </span>
      }
      backdrop={vm.backdrop()}
      open={vm.state.menuOpen}
      menuRef={vm.refs.menu}
      onClose={vm.closeDrawer}
      onOpen={vm.openDrawer}
    >
      <Show when={vm.view() === "chat"}>
        <section class="view on">
          <MessageList
            ref={vm.refs.log}
            messages={currentMessages(vm.state)}
            onFile={vm.attachFile}
          />
          <Composer
            ref={vm.refs.prompt}
            state={vm.state}
            dispatch={vm.dispatch}
            nextSequence={vm.nextSequence}
            onSent={vm.visitChat}
          />
        </section>
      </Show>
      <Show when={vm.view() === "history"}>
        <props.history drafts={vm.state.drafts} onOpen={vm.goChat} />
      </Show>
      <Show when={vm.view() === "settings"}>
        <SettingsView
          theme={vm.state.theme}
          onTheme={(theme) => {
            vm.applyTheme(theme);
            rememberTheme(theme);
          }}
        >
          <RecipeUpload status={vm.recipeStatus()} onStatus={vm.setRecipeStatus} />
        </SettingsView>
      </Show>
    </AppLayout>
  );
}
