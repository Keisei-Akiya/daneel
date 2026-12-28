import { INVALID, VALID, parseRecipe, type RecipeListItem } from "@/packages/contracts/recipe";

export type StoredRow = { name: string; body: string; validation: number };

const readBody = (body: string): unknown => {
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
};

const inspect = (row: StoredRow): RecipeListItem => {
  const parsed = parseRecipe(readBody(row.body));
  if (!parsed.success)
    return { name: row.name, validation: INVALID, error: parsed.issues[0]?.message ?? "invalid" };
  if (row.validation !== VALID)
    return { name: row.name, validation: INVALID, error: "検証に失敗した状態で保存されている" };
  const { description, slots, ui } = parsed.output;
  return { name: row.name, description, validation: VALID, slots, ui };
};

export const toListItems = (rows: readonly StoredRow[]): RecipeListItem[] =>
  rows.map(inspect).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

export const newlyInvalid = (rows: readonly StoredRow[]): string[] =>
  rows
    .filter((row) => row.validation === VALID && inspect(row).validation === INVALID)
    .map((row) => row.name);
