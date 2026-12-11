export type FieldValue = string | number;
export type Field =
  | { id: "name"; label: string; type: "text"; value: string; placeholder: string }
  | { id: "depth"; label: string; type: "select"; options: readonly string[]; value: string }
  | { id: "sources"; label: string; type: "number"; min: number; max: number; value: number };
export type Plugin = {
  id: "image" | "research";
  name: string;
  slash: string;
  fields: readonly Field[];
};
