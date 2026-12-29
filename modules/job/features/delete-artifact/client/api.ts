export const removeArtifact = async (jobId: string) => {
  const res = await globalThis
    .fetch(`/api/results/${encodeURIComponent(jobId)}`, { method: "DELETE" })
    .catch(() => null);
  if (!res?.ok) throw new Error("削除できませんでした。");
};
