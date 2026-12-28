export type RecipeForm = { name: string; description: string; json: string };

const readObject = (text: string): Record<string, unknown> | undefined => {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
};

export const toForm = (name: string, body: string): RecipeForm => {
  const stored = readObject(body);
  if (!stored) return { name, description: "", json: body };
  const { name: _name, description, ...rest } = stored;
  return {
    name,
    description: typeof description === "string" ? description : "",
    json: JSON.stringify(rest, null, 2),
  };
};

export const emptyForm = (): RecipeForm => ({
  name: "",
  description: "",
  json: JSON.stringify(
    {
      workflow: {
        nodes: [{ id: "a", type: "text_to_image", inputs: {} }],
        output: { node: "a", output: "image" },
      },
      promptTemplate: "",
      slots: [],
      ui: { fields: [] },
    },
    null,
    2,
  ),
});

export const fromFile = (
  current: RecipeForm,
  text: string,
  keepName: boolean,
): RecipeForm | undefined => {
  const stored = readObject(text);
  if (!stored) return undefined;
  const next = toForm(current.name, text);
  return {
    name: !keepName && typeof stored.name === "string" ? stored.name : current.name,
    description: typeof stored.description === "string" ? next.description : current.description,
    json: next.json,
  };
};

export const toBody = ({ name, description, json }: RecipeForm): string | undefined => {
  const rest = readObject(json);
  return rest && JSON.stringify({ ...rest, name, description });
};
