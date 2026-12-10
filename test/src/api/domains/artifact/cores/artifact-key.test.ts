import { expect, test } from "bun:test";
import { toKey } from "../../../../../../src/api/domains/artifact/cores/artifact-key";

test("jobId と name から決まったキーになる", () => {
  expect(toKey({ jobId: "j1", name: "out.png" })).toBe("artifacts/j1/out.png");
});

test("経路の抜け出しや空の区切りを拒否する", () => {
  for (const bad of ["..", "a/b", "/a", "a..b", "", ".hidden", "x".repeat(129)]) {
    expect(() => toKey({ jobId: bad, name: "o.png" })).toThrow();
    expect(() => toKey({ jobId: "j", name: bad })).toThrow();
  }
  expect(() => toKey({ jobId: "j", name: "o", extra: 1 })).toThrow();
});
