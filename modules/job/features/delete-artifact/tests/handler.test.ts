import { expect, test } from "bun:test";
import { deleteArtifact } from "@/modules/job/features/delete-artifact/server/handler";
import type { Job } from "@/modules/job/domain";

const run = async (status: Job["status"] | undefined) => {
  const calls: string[] = [];
  const result = await deleteArtifact(
    {
      loadJob: async (id) =>
        status && {
          id,
          kind: "imagine",
          status,
          error: null,
          recipeSnapshot: "{}",
          input: "{}",
          attempts: 1,
        },
      listKeys: async () => ["artifacts/a/result.png"],
      deleteStored: async (key) => void calls.push(`stored ${key}`),
      deleteRecords: async (jobId) => void calls.push(`records ${jobId}`),
    },
    "a",
  );
  return { result, calls };
};

test("完了した Job は実体を消してから記録を消す", async () => {
  expect(await run("done")).toEqual({
    result: "deleted",
    calls: ["stored artifacts/a/result.png", "records a"],
  });
});

test("完了していない Job と存在しない Job は何も消さない", async () => {
  expect(await run("running")).toEqual({ result: "job-not-done", calls: [] });
  expect(await run(undefined)).toEqual({ result: "job-not-found", calls: [] });
});
