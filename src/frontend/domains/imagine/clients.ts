import { hc } from "hono/client";
import type { AppType } from "@/bff";
import type { RecipeListItem } from "@/packages/contracts/recipe";

const api = hc<AppType>("/");

export type RecipePutResult = { ok: boolean; name?: string; messages: string[] };

export const listRecipes = async (): Promise<RecipeListItem[]> => {
  const res = await api.api.recipes.$get().catch(() => null);
  return res?.ok ? (await res.json()).recipes : [];
};

export const putRecipe = async (body: string): Promise<RecipePutResult> => {
  const res = await api.api.recipes
    .$put({}, { init: { body, headers: { "content-type": "application/json" } } })
    .catch(() => null);
  if (!res) return { ok: false, messages: ["通信エラー"] };
  const json = (await res.json().catch(() => ({}))) as {
    name?: string;
    issues?: string[];
    error?: string;
  };
  return res.ok
    ? { ok: true, name: json.name, messages: [] }
    : { ok: false, messages: json.issues ?? [json.error ?? "通信エラー"] };
};
