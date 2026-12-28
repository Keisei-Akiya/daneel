import type { Recipe } from "@/packages/contracts/recipe";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_PROMPT = 4000;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export const composePrompt = (template: string, text: string) => {
  const prompt = [template, text]
    .map((part) => part.trim())
    .filter(Boolean)
    .join("\n");
  return prompt && prompt.length <= MAX_PROMPT ? prompt : undefined;
};

const isPng = (body: ArrayBuffer) =>
  body.byteLength <= MAX_IMAGE_BYTES &&
  PNG_SIGNATURE.every((byte, index) => new Uint8Array(body)[index] === byte);

export const imagesMatchSlots = (slots: Recipe["slots"], images: Record<string, ArrayBuffer>) =>
  Object.keys(images).every((name) => slots.some((slot) => slot.name === name)) &&
  slots.every((slot) => slot.min === 0 || slot.name in images) &&
  Object.values(images).every(isPng);
