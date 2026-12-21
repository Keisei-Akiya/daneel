import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { generateChat } from "./handler";

export const streamReplyRoutes = new Hono().get("/chat", (c) =>
  streamSSE(c, async (stream) => {
    for await (const chunk of generateChat(c.req.query("q") ?? "hi")) {
      await stream.writeSSE({ data: JSON.stringify(chunk) });
    }
  }),
);
