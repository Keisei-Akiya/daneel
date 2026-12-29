export type ArtifactItem = { jobId: string; imageUrl: string };

export const listArtifacts = async (): Promise<ArtifactItem[]> => {
  const res = await globalThis.fetch("/api/results").catch(() => null);
  if (!res?.ok) throw new Error("アーティファクトを読み込めませんでした。");
  return ((await res.json()) as { artifacts: ArtifactItem[] }).artifacts;
};
