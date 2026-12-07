import * as v from "valibot";

const Segment = v.pipe(
  v.string(),
  v.regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/),
  v.check((s) => !s.includes("..")),
);

const ArtifactRef = v.strictObject({ jobId: Segment, name: Segment });

export type ArtifactRef = v.InferOutput<typeof ArtifactRef>;

export const toKey = (input: unknown): string => {
  const { jobId, name } = v.parse(ArtifactRef, input);
  return `artifacts/${jobId}/${name}`;
};
