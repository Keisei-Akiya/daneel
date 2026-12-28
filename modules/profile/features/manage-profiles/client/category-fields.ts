export type CategoryFields =
  | { categoryId: string }
  | { categoryName: string }
  | Record<never, never>;

export const categoryFields = (selection: string, newName: string): CategoryFields | null => {
  if (selection === "uncategorized") return {};
  if (selection === "new") {
    const categoryName = newName.trim();
    return categoryName ? { categoryName } : null;
  }
  const prefix = "category:";
  const categoryId = selection.startsWith(prefix) ? selection.slice(prefix.length) : "";
  return categoryId ? { categoryId } : null;
};
