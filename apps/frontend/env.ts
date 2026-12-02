import { defineEnv, oneOf, string } from "void/env";

export default defineEnv({
  // There is no implicit generator: a missing choice must fail, not fall back to a mock.
  IMAGINE_GENERATOR: oneOf(["modal", "mock"]),
  IMAGINE_ALLOWED_HOSTS: string().optional(),
  MODAL_APP_NAME: string().optional(),
  MODAL_FUNCTION_NAME: string().optional(),
});
