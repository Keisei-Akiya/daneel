import { eq } from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";
import { env } from "cloudflare:workers";
import { db } from "@/platform/database/client";
import { categories, profileCategories, profiles } from "@/modules/profile/database/tables";

export const putProfileImage = (key: string, bytes: ArrayBuffer, mediaType: string) =>
  env.STORAGE.put(key, bytes, { httpMetadata: { contentType: mediaType } });
export const deleteProfileImage = (key: string) => env.STORAGE.delete(key);
export const insertProfile = async (input: {
  id: string;
  name: string;
  description: string;
  mediaType: string;
  storageKey: string;
  categoryId?: string;
  categoryName?: string;
}) => {
  const database = db();
  const { categoryId, categoryName, ...profile } = input;
  let resolvedCategoryId = categoryId;
  let createCategoryId: string | undefined;
  if (!resolvedCategoryId && categoryName) {
    const existing = (
      await database
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.name, categoryName))
        .limit(1)
    )[0];
    resolvedCategoryId = existing?.id ?? uuidv7();
    if (!existing) createCategoryId = resolvedCategoryId;
  }
  const profileInsert = database.insert(profiles).values(profile);
  if (createCategoryId && categoryName && resolvedCategoryId) {
    await database.batch([
      database.insert(categories).values({ id: createCategoryId, name: categoryName }),
      profileInsert,
      database
        .insert(profileCategories)
        .values({ profileId: input.id, categoryId: resolvedCategoryId }),
    ]);
  } else if (resolvedCategoryId) {
    await database.batch([
      profileInsert,
      database
        .insert(profileCategories)
        .values({ profileId: input.id, categoryId: resolvedCategoryId }),
    ]);
  } else {
    await database.batch([profileInsert]);
  }
  return (await database.select().from(profiles).where(eq(profiles.id, input.id)).limit(1))[0];
};
