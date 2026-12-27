import "./styles.css";
import { AppLayout } from "@/platform/ui/app-layout";
import { Show, type Component } from "solid-js";
import { createRecipeUpload, RecipeUpload } from "@/modules/imagine/client";
import { currentMessages, type View } from "./state";
import { createConversationStore } from "./store";
import { Composer } from "./composer";
import { MessageList } from "./message-list";
import { Navigation } from "./navigation";
import type { Drafts } from "@/modules/thread/domain";
import { SettingsView } from "./settings-view";
import { createTheme } from "@/platform/ui/theme";
import { createDrawer } from "@/platform/ui/drawer";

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
  const drawer = createDrawer();
  const theme = createTheme();
  const recipeUpload = createRecipeUpload();
  const goChat = (id: string) => {
    drawer.dismiss();
    vm.goChat(id);
  };
  const startNew = () => {
    drawer.dismiss();
    vm.startNew();
  };
  return (
    <AppLayout
      sidebar={
        <Navigation
          ref={drawer.panelRef}
          newChatRef={drawer.initialFocusRef}
          open={drawer.open()}
          view={vm.view()}
          threads={
            <props.recent drafts={vm.state.drafts} activeId={vm.state.activeId} onOpen={goChat} />
          }
          onNavigate={drawer.close}
          onNewChat={startNew}
        />
      }
      footer={
        <span class="sr-only" data-testid="rendered-at">
          {props.renderedAt?.toISOString()}
        </span>
      }
      backdrop={drawer.backdrop()}
      open={drawer.open()}
      menuRef={drawer.triggerRef}
      onClose={drawer.close}
      onOpen={drawer.show}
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
        <props.history drafts={vm.state.drafts} onOpen={goChat} />
      </Show>
      <Show when={vm.view() === "settings"}>
        <SettingsView theme={theme.theme()} onTheme={theme.change}>
          <RecipeUpload upload={recipeUpload} />
        </SettingsView>
      </Show>
    </AppLayout>
  );
}
