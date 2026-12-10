import * as v from "valibot";
import { Recipe, parseRecipe, type Recipe as RecipeT } from "@/shared/contracts/recipe";

export const VALID = 1;
export const INVALID = 0;

export type StoredRecipe = { name: string; body: string };
export type StoredRow = StoredRecipe & { validation: number };

export type RecipeListItem =
  | { name: string; validation: typeof VALID; slots: RecipeT["slots"]; ui: RecipeT["ui"] }
  | { name: string; validation: typeof INVALID; error: string };

export const toStored = (input: unknown): StoredRecipe => {
  const recipe = v.parse(Recipe, input);
  return { name: recipe.name, body: JSON.stringify(recipe) };
};

export const fromStored = (row: StoredRecipe) => v.parse(Recipe, JSON.parse(row.body));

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
  return { name: row.name, validation: VALID, slots: parsed.output.slots, ui: parsed.output.ui };
};

export const toListItems = (rows: readonly StoredRow[]): RecipeListItem[] =>
  rows.map(inspect).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

export const newlyInvalid = (rows: readonly StoredRow[]): string[] =>
  rows
    .filter((row) => row.validation === VALID && inspect(row).validation === INVALID)
    .map((row) => row.name);
