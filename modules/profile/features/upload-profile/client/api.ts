export const uploadProfile = (form: FormData) =>
  globalThis.fetch("/api/profiles", { method: "POST", body: form });
export const listProfileCategories = async (): Promise<{ id: string; name: string }[]> => {
  const response = await globalThis.fetch("/api/categories").catch(() => null);
  return response?.ok
    ? ((await response.json()) as { categories: { id: string; name: string }[] }).categories
    : [];
};
