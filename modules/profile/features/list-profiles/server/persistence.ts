import { desc } from "drizzle-orm";
import { db } from "@/platform/database/client";
import { profiles } from "@/modules/profile/database/tables";

export const listProfiles = () =>
  db()
    .select({
      id: profiles.id,
      name: profiles.name,
      description: profiles.description,
      mediaType: profiles.mediaType,
      createdAt: profiles.createdAt,
    })
    .from(profiles)
    .orderBy(desc(profiles.createdAt));
