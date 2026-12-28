import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { db } from "@/platform/database/client";
import { profiles } from "@/modules/profile/database/tables";

export const getProfileImage = async (id: string) => {
  const row = await db()
    .select({ storageKey: profiles.storageKey })
    .from(profiles)
    .where(eq(profiles.id, id))
    .get();
  return row ? env.STORAGE.get(row.storageKey) : null;
};
