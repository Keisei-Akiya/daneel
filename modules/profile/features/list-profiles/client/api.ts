import { hc } from "hono/client";
import type { AppType } from "@/apps/api/app";

const api = hc<AppType>("/");
export type ProfileListItem = {
  id: string;
  name: string;
  description: string;
  mediaType: string;
  createdAt: string;
};
export const listProfiles = async (): Promise<ProfileListItem[]> => {
  const res = await api.api.profiles.$get().catch(() => null);
  return res?.ok ? (await res.json()).profiles : [];
};
