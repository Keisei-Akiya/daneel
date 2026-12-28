import * as v from "valibot";

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export type ProfileImageType = (typeof IMAGE_TYPES)[number];
export type ProfileCategoryItem = { id: string; name: string };
export type ProfileCardItem = {
  id: string;
  name: string;
  description: string;
  mediaType: string;
  createdAt: string;
};

const ProfileInputSchema = v.object({
  name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(100)),
  description: v.pipe(v.string(), v.maxLength(1000)),
});
export const parseProfileInput = (input: unknown) => v.safeParse(ProfileInputSchema, input);

export const detectImageType = (bytes: Uint8Array): ProfileImageType | undefined => {
  if (bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b))
    return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return "image/jpeg";
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  )
    return "image/webp";
  return undefined;
};
