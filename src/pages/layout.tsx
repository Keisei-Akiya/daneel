import { useRouter } from "@void/solid";
import { onMount, type JSX } from "solid-js";
import { RecentThreads, useThreadSession } from "@/modules/thread/client";
import { AppLayout } from "@/platform/ui/app-layout";
import { createDrawer } from "@/platform/ui/drawer";
import { SideNav } from "@/platform/ui/side-nav";
import { createTheme } from "@/platform/ui/theme";
import "@/platform/ui/styles.css";

export default function Layout(props: { children: JSX.Element }) {
  const session = useThreadSession();
  const router = useRouter();
  const drawer = createDrawer();
  createTheme();
  onMount(session.restore);
  const item = (href: string, label: string, current: boolean) => ({ href, label, current });
  const at = (path: string) => router.path === path;

  return (
    <AppLayout
      sidebar={
        <SideNav
          ref={drawer.panelRef}
          actionRef={drawer.initialFocusRef}
          open={drawer.open()}
          brand="Daneel"
          items={[
            item("/", "チャット", at("/") || router.path.startsWith("/chat/")),
            item("/history", "履歴", at("/history")),
          ]}
          listTitle="最近"
          list={
            <RecentThreads
              drafts={session.state.drafts}
              activeId={session.state.activeId}
              onOpen={(id) => {
                drawer.dismiss();
                session.open(id);
              }}
            />
          }
          actionLabel="新しいチャット"
          settings={item("/settings", "設定", at("/settings"))}
          onAction={() => {
            drawer.dismiss();
            session.startNew();
          }}
          onNavigate={drawer.close}
        />
      }
      backdrop={drawer.backdrop()}
      open={drawer.open()}
      menuRef={drawer.triggerRef}
      onClose={drawer.close}
      onOpen={drawer.show}
    >
      {props.children}
    </AppLayout>
  );
}
