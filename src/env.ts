import { defineEnv, string } from "void/env";

export default defineEnv({
  ARTIFACT_TOKEN: string(),
  MODAL_URL: string().optional(),
  MODAL_TOKEN: string().optional(),
});
