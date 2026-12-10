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
