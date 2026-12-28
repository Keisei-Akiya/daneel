import type { SlotImages } from "@/modules/imagine/client";
import type { Drafts, Message, Titles } from "@/modules/thread/domain";

type DraftSnapshot = { drafts: Drafts; titles: Titles; query: string };

const storable = (images: SlotImages): SlotImages =>
  Object.fromEntries(Object.entries(images).filter(([, image]) => image.kind === "profile"));

const restored = (message: Message): Message => {
  if (message.role === "user") return message;
  if (message.kind === "recipe-run" && message.images)
    return { ...message, images: storable(message.images) };
  if ((message.kind === "profile-categories" || message.kind === "profile-list") && message.pick)
    return { ...message, pick: { ...message.pick, images: storable(message.pick.images) } };
  return message;
};

const upgraded = (message: Message): Message[] => {
  if (message.role === "user") return [message];
  if ((message.kind as string) === "image-input") return [];
  if (message.kind !== "recipe-run" || !("jobId" in message)) return [message];
  const { jobId, ...run } = message;
  return [
    run,
    { role: "assistant", kind: "recipe-job", recipeName: run.recipeName, jobId: String(jobId) },
  ];
};

export const upgradeDrafts = (drafts: Drafts): Drafts =>
  Object.fromEntries(
    Object.entries(drafts).map(([id, messages]) => [id, messages.flatMap(upgraded).map(restored)]),
  );

export const readDrafts = (): Partial<DraftSnapshot> => {
  const snapshot: Partial<DraftSnapshot> = {};
  try {
    const drafts = localStorage.getItem("daneel-drafts");
    if (drafts) snapshot.drafts = upgradeDrafts(JSON.parse(drafts));
  } catch {}
  try {
    const titles = localStorage.getItem("daneel-titles");
    if (titles) snapshot.titles = JSON.parse(titles);
  } catch {}
  try {
    const query = sessionStorage.getItem("daneel-query");
    if (query) snapshot.query = query;
  } catch {}
  return snapshot;
};

export const writeDrafts = ({ drafts, titles, query }: DraftSnapshot): void => {
  try {
    localStorage.setItem("daneel-drafts", JSON.stringify(drafts));
  } catch {}
  try {
    localStorage.setItem("daneel-titles", JSON.stringify(titles));
  } catch {}
  try {
    sessionStorage.setItem("daneel-query", query);
  } catch {}
};
