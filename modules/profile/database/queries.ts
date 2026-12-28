import { eq } from "drizzle-orm";
import { db } from "@/platform/database/client";
import { categories } from "@/modules/profile/database/tables";

export const getCategory = async (id: string) =>
  (
    await db().select({ id: categories.id }).from(categories).where(eq(categories.id, id)).limit(1)
  )[0];
