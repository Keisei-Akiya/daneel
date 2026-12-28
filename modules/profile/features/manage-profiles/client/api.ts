export type ProfileListItem = {
  id: string;
  name: string;
  description: string;
  mediaType: string;
  createdAt: string;
};
export const listCategories = async (): Promise<{ id: string; name: string }[]> => {
  const res = await globalThis.fetch("/api/categories");
  if (!res.ok) throw new Error("分類を読み込めませんでした。");
  const data = (await res.json()) as { categories: { id: string; name: string }[] };
  return data.categories;
};
export const listProfiles = async (categoryId?: string): Promise<ProfileListItem[]> => {
  const url = categoryId
    ? `/api/profiles?categoryId=${encodeURIComponent(categoryId)}`
    : "/api/profiles?uncategorized=true";
  const res = await globalThis.fetch(url).catch(() => null);
  return res?.ok ? ((await res.json()) as { profiles: ProfileListItem[] }).profiles : [];
};
