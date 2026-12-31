import * as v from "valibot";

export const NODE_TYPES = ["text_to_image", "comfy_workflow"] as const;

const Name = v.pipe(v.string(), v.regex(/^[a-z][a-z0-9_]*$/), v.maxLength(64));

const NodeRef = v.object({ node: Name, output: Name });
const NodeInput = v.union([v.string(), v.number(), v.boolean(), NodeRef]);

const RecipeNode = v.strictObject({
  id: Name,
  type: v.picklist(NODE_TYPES),
  inputs: v.record(Name, NodeInput),
});

const RecipeWorkflow = v.pipe(
  v.strictObject({
    nodes: v.pipe(v.array(RecipeNode), v.minLength(1), v.maxLength(64)),
    output: NodeRef,
  }),
  v.check(
    ({ nodes, output }) => nodes.some((n) => n.id === output.node),
    "output が存在しないノードを指している",
  ),
  v.check(
    ({ nodes }) => new Set(nodes.map((n) => n.id)).size === nodes.length,
    "ノード id が重複している",
  ),
);

const RecipeSlot = v.pipe(
  v.strictObject({
    name: Name,
    label: v.pipe(v.string(), v.maxLength(120)),
    min: v.pipe(v.number(), v.integer(), v.minValue(0)),
    max: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(16)),
  }),
  v.check(({ min, max }) => min <= max, "min が max を超えている"),
);

const UiField = v.strictObject({
  kind: v.picklist(["text", "number", "toggle", "select"]),
  name: Name,
  label: v.pipe(v.string(), v.maxLength(120)),
  options: v.optional(v.pipe(v.array(v.string()), v.maxLength(64))),
});

const RecipeUi = v.strictObject({
  fields: v.pipe(v.array(UiField), v.maxLength(32)),
});

const ModelFolder = v.picklist([
  "checkpoints",
  "clip",
  "clip_vision",
  "configs",
  "controlnet",
  "diffusers",
  "diffusion_models",
  "embeddings",
  "gligen",
  "hypernetworks",
  "ipadapter",
  "loras",
  "photomaker",
  "style_models",
  "text_encoders",
  "unet",
  "upscale_models",
  "vae",
]);

const RecipeModel = v.strictObject({
  repository: v.pipe(
    v.string(),
    v.regex(
      /^(?:(?:Comfy-Org|lightx2v|lrzjason)\/[A-Za-z0-9._-]+|(?:stabilityai\/stable-diffusion-xl-base-1\.0|xinsir\/controlnet-openpose-sdxl-1\.0|h94\/IP-Adapter))$/,
    ),
  ),
  revision: v.pipe(v.string(), v.regex(/^[0-9a-f]{40}$/)),
  path: v.pipe(
    v.string(),
    v.regex(/^(?!\/)(?!.*(?:^|\/)\.\.?(?:\/|$))[A-Za-z0-9._/-]+\.safetensors$/),
  ),
  folder: ModelFolder,
});

export type RecipeModel = v.InferOutput<typeof RecipeModel>;

export const Recipe = v.pipe(
  v.strictObject({
    name: v.pipe(v.string(), v.minLength(1), v.maxLength(120)),
    description: v.optional(v.pipe(v.string(), v.maxLength(1000))),
    workflow: RecipeWorkflow,
    models: v.optional(v.pipe(v.array(RecipeModel), v.maxLength(64))),
    promptTemplate: v.pipe(v.string(), v.maxLength(8000)),
    slots: v.pipe(v.array(RecipeSlot), v.maxLength(16)),
    ui: RecipeUi,
  }),
  v.check(
    ({ workflow, models }) =>
      workflow.nodes.find((node) => node.id === workflow.output.node)?.type !== "comfy_workflow" ||
      (models?.length ?? 0) > 0,
    "comfy_workflow レシピにはモデル宣言が必要",
  ),
);

export type Recipe = v.InferOutput<typeof Recipe>;

export const parseRecipe = (input: unknown) => v.safeParse(Recipe, input);
export const parseUi = (input: unknown) => v.safeParse(RecipeUi, input);

export const VALID = 1;
export const INVALID = 0;

export type RecipeListItem =
  | {
      name: string;
      description?: string | undefined;
      validation: typeof VALID;
      slots: Recipe["slots"];
      ui: Recipe["ui"];
    }
  | { name: string; validation: typeof INVALID; error: string };
