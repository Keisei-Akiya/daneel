import { render } from "@solidjs/web";
import { App } from "@/apps/web/src/app";
import "@/platform/ui/styles.css";

const root = document.getElementById("root");

if (root) render(() => <App />, root);
