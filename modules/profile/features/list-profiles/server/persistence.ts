import { desc, eq, notExists } from "drizzle-orm";
import { db } from "@/platform/database/client";
import { categories, profileCategories, profiles } from "@/modules/profile/database/tables";

export const listCategories = async () =>
  db()
    .select({ id: categories.id, name: categories.name })
    .from(categories)
    .orderBy(categories.name);

export const listProfiles = (categoryId?: string, uncategorized = false) => {
  const query = db()
    .select({
      id: profiles.id,
      name: profiles.name,
      description: profiles.description,
      mediaType: profiles.mediaType,
      createdAt: profiles.createdAt,
    })
    .from(profiles);
  if (categoryId) {
    return query
      .innerJoin(profileCategories, eq(profileCategories.profileId, profiles.id))
      .where(eq(profileCategories.categoryId, categoryId))
      .orderBy(desc(profiles.createdAt));
  }
  if (uncategorized) {
    return query
      .where(
        notExists(
          db().select().from(profileCategories).where(eq(profileCategories.profileId, profiles.id)),
        ),
      )
      .orderBy(desc(profiles.createdAt));
  }
  return query.orderBy(desc(profiles.createdAt));
};
