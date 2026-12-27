import { env } from "cloudflare:workers";
import { toKey } from "@/modules/artifact/domain";

export const putArtifact = async (ref: unknown, body: ArrayBuffer, contentType: string) => {
  const key = toKey(ref);
  await env.STORAGE.put(key, body, { httpMetadata: { contentType } });
  return key;
};

export const getArtifact = async (ref: unknown) => env.STORAGE.get(toKey(ref));

export const hasArtifact = async (ref: unknown) => (await env.STORAGE.head(toKey(ref))) !== null;

export const readStoredBytes = async (key: string) => (await env.STORAGE.get(key))?.arrayBuffer();
