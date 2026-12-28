import * as v from "valibot";

const Segment = v.pipe(
  v.string(),
  v.regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/),
  v.check((s) => !s.includes("..")),
);

const ArtifactRef = v.strictObject({ jobId: Segment, name: Segment });

export const toKey = (input: unknown): string => {
  const { jobId, name } = v.parse(ArtifactRef, input);
  return `artifacts/${jobId}/${name}`;
};

const encoder = new TextEncoder();

const xorDiff = (a: Uint8Array, b: Uint8Array): number =>
  a.reduce((acc, byte, i) => acc | (byte ^ (b[i] ?? 0)), a.length ^ b.length);

export const isAuthorized = (header: string | undefined, token: string): boolean => {
  const presented = header?.match(/^Bearer (.+)$/)?.[1];
  return (
    token.length > 0 &&
    presented !== undefined &&
    xorDiff(encoder.encode(presented), encoder.encode(token)) === 0
  );
};
