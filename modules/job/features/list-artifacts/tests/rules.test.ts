import { expect, test } from "bun:test";
import { toArtifactItem } from "@/modules/job/features/list-artifacts/server/rules";

test("保存キーから画像の URL を作る", () => {
  expect(toArtifactItem({ jobId: "a", storageKey: "artifacts/a/result.png" })).toEqual({
    jobId: "a",
    imageUrl: "/api/artifacts/a/result.png",
  });
});
