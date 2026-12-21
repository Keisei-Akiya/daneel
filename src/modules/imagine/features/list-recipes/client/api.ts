import { hc } from "hono/client";
import type { AppType } from "@/apps/api/app";
import type { RecipeListItem } from "@/packages/contracts/recipe";

const api = hc<AppType>("/");

export const listRecipes = async (): Promise<RecipeListItem[]> => {
  const res = await api.api.recipes.$get().catch(() => null);
  return res?.ok ? (await res.json()).recipes : [];
};
