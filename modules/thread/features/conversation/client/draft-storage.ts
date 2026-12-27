import type { Drafts } from "@/modules/thread/domain";

type DraftSnapshot = { drafts: Drafts; query: string };

const withoutRetiredMessages = (drafts: Drafts): Drafts =>
  Object.fromEntries(
    Object.entries(drafts).map(([id, messages]) => [
      id,
      messages.filter(
        (message) => message.role === "user" || (message.kind as string) !== "image-input",
      ),
    ]),
  );

export const readDrafts = (): Partial<DraftSnapshot> => {
  const snapshot: Partial<DraftSnapshot> = {};
  try {
    const drafts = localStorage.getItem("daneel-drafts");
    if (drafts) snapshot.drafts = withoutRetiredMessages(JSON.parse(drafts));
  } catch {}
  try {
    const query = sessionStorage.getItem("daneel-query");
    if (query) snapshot.query = query;
  } catch {}
  return snapshot;
};

export const writeDrafts = ({ drafts, query }: DraftSnapshot): void => {
  try {
    localStorage.setItem("daneel-drafts", JSON.stringify(drafts));
  } catch {}
  try {
    sessionStorage.setItem("daneel-query", query);
  } catch {}
};
