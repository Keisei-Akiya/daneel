import type { JobView } from "./job.ts";

export type Seed = number & { readonly __brand: "Seed" };

/** An Imagine Job also reports the seed it ran with. */
export type ImagineJobView = JobView & Readonly<{ kind: "imagine"; seed: Seed }>;
