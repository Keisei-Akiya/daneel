import assert from "node:assert/strict";
import { describe, it } from "node:test";
import config from "../void.config.ts";

describe("global viewport metadata", () => {
  it("sets one device-width viewport without disabling zoom", () => {
    const viewports = config.head?.meta?.filter((meta) => meta.name === "viewport") ?? [];

    assert.deepEqual(viewports, [
      { name: "viewport", content: "width=device-width, initial-scale=1" },
    ]);
  });
});
