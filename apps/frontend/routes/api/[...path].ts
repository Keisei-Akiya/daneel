import { app } from "@daneel/bff";
import { defineHandler } from "void";

const forward = defineHandler((c) => app.fetch(c.req.raw));

export const GET = forward;
export const POST = forward;
