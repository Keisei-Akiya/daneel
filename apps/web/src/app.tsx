import { createRootRoute, createRoute, createRouter, RouterProvider } from "@tanstack/solid-router";
import { Layout } from "@/apps/web/src/layout";
import { ArtifactsPage } from "@/apps/web/src/routes/artifacts";
import { ChatPage, HomePage } from "@/apps/web/src/routes/chat";
import { HistoryPage } from "@/apps/web/src/routes/history";
import { SettingsPage } from "@/apps/web/src/routes/settings";

const rootRoute = createRootRoute({ component: Layout });
const at = <P extends string>(path: P, component: () => unknown) =>
  createRoute({ getParentRoute: () => rootRoute, path, component: component as never });

const router = createRouter({
  routeTree: rootRoute.addChildren([
    at("/", HomePage),
    at("/chat/$id", ChatPage),
    at("/history", HistoryPage),
    at("/artifacts", ArtifactsPage),
    at("/settings", SettingsPage),
  ]),
});

export const App = () => <RouterProvider router={router} />;
