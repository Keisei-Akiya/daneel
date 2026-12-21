import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { voidSolid } from "@void/solid/plugin";
import { defineConfig } from "vite";
import { voidPlugin } from "void";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  plugins: [tailwindcss(), voidPlugin(), voidSolid()],
  server: { watch: { ignored: ["**/apps/modal/**"] } },
});
