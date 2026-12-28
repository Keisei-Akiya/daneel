import { toBody, type RecipeForm } from "./form";

const url = (name: string) => `/api/recipes/${encodeURIComponent(name)}`;

export const readRecipe = async (name: string): Promise<{ name: string; body: string }> => {
  const res = await globalThis.fetch(url(name));
  if (!res.ok) throw new Error("このレシピはありません。");
  return (await res.json()) as { name: string; body: string };
};

export const storeRecipe = async (currentName: string | null, form: RecipeForm): Promise<void> => {
  const body = toBody(form);
  if (body === undefined) throw new Error("JSON の形式が崩れています。");
  const res =
    currentName === null
      ? await globalThis.fetch("/api/recipes", { method: "POST", body })
      : await globalThis.fetch(url(currentName), { method: "PUT", body });
  if (res.ok) return;
  if (res.status === 409) throw new Error("同じ名前のレシピがあります。");
  const data = (await res.json().catch(() => ({}))) as { issues?: string[] };
  throw new Error(`保存できませんでした。${data.issues?.join(" / ") ?? ""}`);
};
