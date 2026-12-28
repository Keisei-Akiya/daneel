import { env } from "cloudflare:workers";
import { db } from "@/platform/database/client";
import { profiles } from "@/modules/profile/database/tables";

export const putProfileImage = (key: string, bytes: ArrayBuffer, mediaType: string) =>
  env.STORAGE.put(key, bytes, { httpMetadata: { contentType: mediaType } });
export const deleteProfileImage = (key: string) => env.STORAGE.delete(key);
export const insertProfile = async (input: {
  name: string;
  description: string;
  mediaType: string;
  storageKey: string;
}) => (await db().insert(profiles).values(input).returning())[0];
