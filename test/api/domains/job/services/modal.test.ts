import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";

const fakeEnv: { MODAL_URL?: string; MODAL_TOKEN?: string } = {};
mock.module("void/env", () => ({ env: fakeEnv }));
const { runModal } = await import("../../../../../src/api/domains/job/services/modal");

const originalFetch = globalThis.fetch;

beforeEach(() => {
  fakeEnv.MODAL_URL = "https://modal.example/execute";
  fakeEnv.MODAL_TOKEN = "test-token";
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("runModal", () => {
  it("returns response bytes and sends bearer authorization", async () => {
    globalThis.fetch = mock(async (_input, init) => {
      const headers = new Headers(init?.headers);
      expect(headers.get("authorization")).toBe("Bearer test-token");
      expect(headers.get("content-type")).toBe("application/json");
      expect(init?.method).toBe("POST");
      return new Response(new Uint8Array([137, 80, 78, 71]), { status: 200 });
    }) as typeof fetch;

    const result = await runModal({ id: "workflow" });
    expect(result.ok).toBe(true);
    if (result.ok) expect([...new Uint8Array(result.bytes)]).toEqual([137, 80, 78, 71]);
  });

  it("classifies HTTP 503 as transient", async () => {
    globalThis.fetch = mock(async () => new Response(null, { status: 503 })) as typeof fetch;
    expect(await runModal({})).toMatchObject({ ok: false, classification: "transient" });
  });

  it("classifies HTTP 400 as permanent", async () => {
    globalThis.fetch = mock(async () => new Response(null, { status: 400 })) as typeof fetch;
    expect(await runModal({})).toMatchObject({ ok: false, classification: "permanent" });
  });

  it("classifies network errors as transient", async () => {
    globalThis.fetch = mock(async () => { throw new Error("network unavailable"); }) as typeof fetch;
    expect(await runModal({})).toMatchObject({ ok: false, classification: "transient" });
  });

  it("returns a permanent error when the URL is missing", async () => {
    delete fakeEnv.MODAL_URL;
    const fetch = mock(originalFetch);
    globalThis.fetch = fetch;
    expect(await runModal({})).toMatchObject({ ok: false, classification: "permanent" });
    expect(fetch).not.toHaveBeenCalled();
  });
});
