import { Outlet, useLocation } from "@tanstack/solid-router";
import { RecentThreads, useThreadSession } from "@/modules/thread/client";
import { AppLayout } from "@/platform/ui/app-layout";
import { createDrawer } from "@/platform/ui/drawer";
import { SideNav } from "@/platform/ui/side-nav";
import { createTheme } from "@/platform/ui/theme";

export function Layout() {
  const session = useThreadSession();
  const location = useLocation();
  const drawer = createDrawer();
  createTheme();
  const path = () => location().pathname;
  const item = (href: string, label: string, current: boolean) => ({ href, label, current });

  return (
    <AppLayout
      sidebar={
        <SideNav
          ref={drawer.panelRef}
          actionRef={drawer.initialFocusRef}
          open={drawer.open()}
          brand="Daneel"
          items={[
            item("/", "チャット", path() === "/" || path().startsWith("/chat/")),
            item("/history", "履歴", path() === "/history"),
            item("/profiles", "プロファイル", path() === "/profiles"),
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
          settings={item("/settings", "設定", path() === "/settings")}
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
      <Outlet />
    </AppLayout>
  );
}
