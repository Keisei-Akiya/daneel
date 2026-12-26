import { expect, test } from "bun:test";
import { toJobView } from "@/modules/job/features/read-job/server/rules";

test("done の Job だけ画像 URL を返す", () => {
  expect(toJobView({ id: "a", status: "done", error: null }).imageUrl).toBe(
    "/api/artifacts/a/result.png",
  );
  expect(toJobView({ id: "a", status: "running", error: null }).imageUrl).toBeNull();
  expect(toJobView({ id: "a", status: "failed", error: "x" })).toMatchObject({
    error: "x",
    imageUrl: null,
  });
});
