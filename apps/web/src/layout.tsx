import { Outlet, useLocation, useNavigate } from "@tanstack/solid-router";
import { RecentThreads, useThreadSession } from "@/modules/thread/client";
import { AppLayout } from "@/platform/ui/app-layout";
import { BottomNav } from "@/platform/ui/bottom-nav";
import { createDrawer } from "@/platform/ui/drawer";
import { SideNav } from "@/platform/ui/side-nav";
import { createTheme } from "@/platform/ui/theme";

export function Layout() {
  const session = useThreadSession();
  const location = useLocation();
  const navigate = useNavigate();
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
          ]}
          listTitle="最近"
          list={
            <RecentThreads
              drafts={session.state.drafts}
              titles={session.state.titles}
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
      footer={
        <BottomNav
          current={
            path() === "/artifacts"
              ? "artifacts"
              : path() === "/" || path().startsWith("/chat/")
                ? "home"
                : undefined
          }
          onHome={session.startNew}
          onArtifacts={() => void navigate({ to: "/artifacts" })}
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
