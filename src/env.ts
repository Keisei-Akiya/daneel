import { defineEnv, string } from "void/env";

export default defineEnv({
  ARTIFACT_TOKEN: string().optional(),
  MODAL_URL: string().optional(),
  MODAL_TOKEN: string().optional(),
});
