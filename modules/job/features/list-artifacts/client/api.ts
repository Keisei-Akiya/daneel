export type ArtifactItem = { jobId: string; imageUrl: string };

export type ArtifactPage = { artifacts: ArtifactItem[]; next: string | null };

export const listArtifacts = async (before?: string): Promise<ArtifactPage> => {
  const query = before ? `?before=${encodeURIComponent(before)}` : "";
  const res = await globalThis.fetch(`/api/results${query}`).catch(() => null);
  if (!res?.ok) throw new Error("アーティファクトを読み込めませんでした。");
  return (await res.json()) as ArtifactPage;
};
