import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { kv } from "void/kv";
import { generateChat } from "@/api";

export const app = new Hono()
  .basePath("/api")
  .get("/ping", (c) => c.json({ ok: true }))
  .get("/session/:id", async (c) => c.json(await kv.get(`session:${c.req.param("id")}`)))
  .get("/chat", (c) =>
    streamSSE(c, async (stream) => {
      for await (const chunk of generateChat(c.req.query("q") ?? "hi")) {
        await stream.writeSSE({ data: JSON.stringify(chunk) });
      }
    }),
  );
export type AppType = typeof app;
