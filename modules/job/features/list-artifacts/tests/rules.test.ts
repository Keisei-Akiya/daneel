import { expect, test } from "bun:test";
import { toPage } from "@/modules/job/features/list-artifacts/server/rules";

const records = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: `id-${i}`,
    jobId: `job-${i}`,
    storageKey: `artifacts/job-${i}/result.png`,
  }));

test("15件を超えるときは15件と、15件目の id を続きの位置として返す", () => {
  const page = toPage(records(16));
  expect(page.artifacts).toHaveLength(15);
  expect(page.artifacts[0]).toEqual({
    jobId: "job-0",
    imageUrl: "/api/artifacts/job-0/result.png",
  });
  expect(page.next).toBe("id-14");
});

test("15件以下なら続きは無い", () => {
  expect(toPage(records(15)).next).toBeNull();
  expect(toPage(records(0))).toEqual({ artifacts: [], next: null });
});
