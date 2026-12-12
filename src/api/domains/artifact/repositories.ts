import { storage } from "void/storage";
import { db } from "void/db";
import { artifacts } from "@/api/domains/job/schema";
import { toKey } from "./cores/artifact-key";

export const putArtifact = async (ref: unknown, body: ArrayBuffer, contentType: string) => {
  const key = toKey(ref);
  await storage.put(key, body, { httpMetadata: { contentType } });
  return key;
};

export const saveArtifactRecord = async (jobId: string, mediaType: string, storageKey: string) => {
  await db.insert(artifacts).values({ jobId, mediaType, storageKey });
};

export const getArtifact = async (ref: unknown) => storage.get(toKey(ref));

export const hasArtifact = async (ref: unknown) => (await storage.head(toKey(ref))) !== null;
