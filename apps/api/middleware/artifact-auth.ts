import { env } from "cloudflare:workers";
import type { MiddlewareHandler } from "hono";
import { isAuthorized } from "@/modules/artifact/server";

export const artifactAuth: MiddlewareHandler = (c, next) =>
  isAuthorized(c.req.header("authorization"), String(env.ARTIFACT_TOKEN ?? ""))
    ? next()
    : Promise.resolve(c.json({ error: "unauthorized" }, 401));
