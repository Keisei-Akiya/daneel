import { Hono } from "hono";
import { v7 as uuidv7 } from "uuid";
import { MAX_IMAGE_BYTES, detectImageType, parseProfileInput } from "@/modules/profile/domain";
import { checkProfileContentLength } from "./rules";
import { deleteProfileImage, insertProfile, putProfileImage } from "./persistence";
import { getCategory } from "@/modules/profile/database/queries";

export const uploadProfileRoutes = new Hono().post("/profiles", async (c) => {
  const verdict = checkProfileContentLength(c.req.header("content-length"));
  if (verdict === "length-required") return c.json({ error: "length-required" }, 411);
  if (verdict === "too-large") return c.json({ error: "too-large" }, 413);
  if (verdict !== "ok") return c.json({ error: "invalid-length" }, 400);
  let form: FormData;
  try {
    form = await c.req.formData();
  } catch {
    return c.json({ error: "invalid-form" }, 400);
  }
  const names = form.getAll("name");
  const descriptions = form.getAll("description");
  const images = form.getAll("image");
  const categoryIds = form.getAll("categoryId");
  const categoryNames = form.getAll("categoryName");
  if (
    names.length !== 1 ||
    descriptions.length !== 1 ||
    images.length !== 1 ||
    categoryIds.length > 1 ||
    categoryNames.length > 1 ||
    !(images[0] instanceof File)
  )
    return c.json({ error: "invalid-fields" }, 400);
  const input = parseProfileInput({ name: names[0], description: descriptions[0] });
  if (!input.success) return c.json({ error: "invalid-profile" }, 400);
  const image = images[0];
  if (image.size < 1 || image.size > MAX_IMAGE_BYTES) return c.json({ error: "image-size" }, 413);
  const bytes = new Uint8Array(await image.arrayBuffer());
  const mediaType = detectImageType(bytes);
  if (!mediaType) return c.json({ error: "image-type" }, 415);
  const rawCategoryName = categoryNames[0];
  if (rawCategoryName !== undefined && typeof rawCategoryName !== "string")
    return c.json({ error: "invalid-category" }, 400);
  const categoryName = rawCategoryName?.trim() || undefined;
  if (categoryIds.length && categoryName) return c.json({ error: "invalid-fields" }, 400);
  let categoryId: string | undefined;
  if (categoryIds.length) {
    if (typeof categoryIds[0] !== "string" || !(await getCategory(categoryIds[0])))
      return c.json({ error: "category-not-found" }, 400);
    categoryId = categoryIds[0];
  }
  const id = uuidv7();
  const storageKey = `profiles/${id}`;
  await putProfileImage(storageKey, bytes.buffer as ArrayBuffer, mediaType);
  try {
    const profile = await insertProfile({
      id,
      ...input.output,
      mediaType,
      storageKey,
      categoryId,
      categoryName,
    });
    return c.json(
      {
        profile: {
          id: profile.id,
          name: profile.name,
          description: profile.description,
          mediaType: profile.mediaType,
          createdAt: profile.createdAt,
        },
      },
      201,
    );
  } catch (error) {
    await deleteProfileImage(storageKey);
    console.error("profile save failed", error);
    return c.json({ error: "save-failed" }, 500);
  }
});
