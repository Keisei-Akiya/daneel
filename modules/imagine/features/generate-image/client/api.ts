export type JobView = {
  id: string;
  status: "pending" | "running" | "done" | "failed";
  error: string | null;
  imageUrl: string | null;
  deleted: boolean;
};

export const startJob = async (
  recipeName: string,
  text: string,
  images: Record<string, Blob>,
): Promise<string> => {
  const form = new FormData();
  form.set("recipeName", recipeName);
  form.set("text", text);
  for (const [slot, image] of Object.entries(images)) form.set(slot, image, `${slot}.png`);
  const res = await globalThis.fetch("/api/jobs", { method: "POST", body: form });
  if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error);
  return ((await res.json()) as { jobId: string }).jobId;
};

export const readJob = async (jobId: string): Promise<JobView | undefined> => {
  const res = await globalThis.fetch(`/api/jobs/${encodeURIComponent(jobId)}`).catch(() => null);
  return res?.ok ? ((await res.json()) as JobView) : undefined;
};
