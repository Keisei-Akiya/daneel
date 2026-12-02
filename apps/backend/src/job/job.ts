import type { JobId, JobKind, JobProgress, JobStatus, JobView } from "@daneel/contracts";

/** A Job as stored. `input` is the kind-specific request, as JSON. */
export type Job = Readonly<{
  id: JobId;
  kind: JobKind;
  status: JobStatus;
  createdAt: string;
  input: unknown;
  error?: string;
}>;

/** UUIDv7 (RFC 9562): 48-bit millisecond timestamp, then random bits. */
export const newJobId = (now: Date = new Date()): JobId => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const time = BigInt(now.getTime());
  for (let i = 0; i < 6; i += 1) bytes[i] = Number((time >> BigInt(8 * (5 - i))) & 0xffn);
  bytes[6] = (bytes[6]! & 0x0f) | 0x70;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}` as JobId;
};

export const isJobId = (value: string): value is JobId =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);

export const newJob = (kind: JobKind, input: unknown, now: Date = new Date()): Job => ({
  id: newJobId(now),
  kind,
  status: "pending",
  createdAt: now.toISOString(),
  input,
});

export const transition = (job: Job, status: JobStatus, error?: string): Job => ({
  ...job,
  status,
  ...(error === undefined ? {} : { error }),
});

export const toView = (job: Job, progress?: JobProgress): JobView => ({
  id: job.id,
  kind: job.kind,
  status: job.status,
  createdAt: job.createdAt,
  ...(job.error === undefined ? {} : { error: job.error }),
  ...(job.status === "running" && progress ? { progress: { ...progress } } : {}),
});
