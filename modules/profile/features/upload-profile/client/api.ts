import { hc } from "hono/client";
import type { AppType } from "@/apps/api/app";

const api = hc<AppType>("/");
export const uploadProfile = (form: FormData) => api.api.profiles.$post({ form });
