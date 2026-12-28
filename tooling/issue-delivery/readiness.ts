export const hasFreshPoller = (
  pollers: ReadonlyArray<{ lastAccessTime?: unknown }>,
  nowMs: number,
): boolean =>
  pollers.some(({ lastAccessTime }) => {
    if (!lastAccessTime || typeof lastAccessTime !== "object") return false;
    const seconds = Number(Reflect.get(lastAccessTime, "seconds") ?? 0);
    const nanos = Number(Reflect.get(lastAccessTime, "nanos") ?? 0);
    const lastAccessMs = seconds * 1000 + nanos / 1_000_000;
    return Number.isFinite(lastAccessMs) && lastAccessMs <= nowMs && nowMs - lastAccessMs <= 90_000;
  });
