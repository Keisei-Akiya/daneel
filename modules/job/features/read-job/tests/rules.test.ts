import { expect, test } from "bun:test";
import { toJobView } from "@/modules/job/features/read-job/server/rules";

test("done の Job だけ画像 URL を返す", () => {
  expect(toJobView({ id: "a", status: "done", error: null }, true).imageUrl).toBe(
    "/api/artifacts/a/result.png",
  );
  expect(toJobView({ id: "a", status: "running", error: null }, true).imageUrl).toBeNull();
  expect(toJobView({ id: "a", status: "failed", error: "x" }, false)).toMatchObject({
    error: "x",
    imageUrl: null,
  });
});
test("完了して記録が無い Job は削除済みになる", () => {
  expect(toJobView({ id: "a", status: "done", error: null }, false)).toMatchObject({
    imageUrl: null,
    deleted: true,
  });
});
