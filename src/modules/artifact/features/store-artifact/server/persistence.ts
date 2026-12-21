import { storage } from "void/storage";
import { toKey } from "@/modules/artifact/domain";

export const putArtifact = async (ref: unknown, body: ArrayBuffer, contentType: string) => {
  const key = toKey(ref);
  await storage.put(key, body, { httpMetadata: { contentType } });
  return key;
};

export const getArtifact = async (ref: unknown) => storage.get(toKey(ref));

export const hasArtifact = async (ref: unknown) => (await storage.head(toKey(ref))) !== null;
