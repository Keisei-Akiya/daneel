import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";

const fakeEnv: { MODAL_URL?: string; MODAL_TOKEN?: string } = {};
mock.module("cloudflare:workers", () => ({ env: fakeEnv }));
const { pollModal, startModal } = await import("@/platform/modal/index");

const originalFetch = globalThis.fetch;

beforeEach(() => {
  fakeEnv.MODAL_URL = "https://modal.example/execute";
  fakeEnv.MODAL_TOKEN = "test-token";
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

const respond = (response: () => Response) => {
  globalThis.fetch = mock(async () => response()) as unknown as typeof fetch;
};

describe("Modal", () => {
  it("予約は bearer 認証で送り、呼び出し id を受け取る", async () => {
    globalThis.fetch = mock(async (_input, init) => {
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer test-token");
      return Response.json({ callId: "fc-1" }, { status: 202 });
    }) as typeof fetch;
    expect(await startModal({})).toEqual({ ok: true, callId: "fc-1" });
  });

  it("結果は、できるまで未完了で、できたら画像を返す", async () => {
    respond(() => new Response(null, { status: 202 }));
    expect(await pollModal("fc-1")).toEqual({ ok: true, done: false });
    respond(() => new Response(new Uint8Array([137, 80]), { status: 200 }));
    const result = await pollModal("fc-1");
    expect(result.ok && result.done && [...new Uint8Array(result.bytes)]).toEqual([137, 80]);
  });

  it("503 と通信エラーは一時的、400 は直せない失敗にする", async () => {
    respond(() => new Response(null, { status: 503 }));
    expect(await pollModal("fc-1")).toMatchObject({ classification: "transient" });
    respond(() => {
      throw new Error("network unavailable");
    });
    expect(await startModal({})).toMatchObject({ classification: "transient" });
    respond(() => new Response(null, { status: 400 }));
    expect(await startModal({})).toMatchObject({ classification: "permanent" });
  });

  it("URL がなければ送らない", async () => {
    delete fakeEnv.MODAL_URL;
    const fetch = mock(originalFetch);
    globalThis.fetch = fetch;
    expect(await startModal({})).toMatchObject({ classification: "permanent" });
    expect(fetch).not.toHaveBeenCalled();
  });
});
