import tailwindcss from "@tailwindcss/vite";
import { voidSolid } from "@void/solid/plugin";
import { defineConfig } from "vite";
import { voidPlugin } from "void";

export default defineConfig({
  plugins: [tailwindcss(), voidPlugin(), voidSolid()],
});
