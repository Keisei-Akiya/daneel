import { HistoryView, useThreadSession } from "@/modules/thread/client";

export function HistoryPage() {
  const session = useThreadSession();
  return (
    <HistoryView
      drafts={session.state.drafts}
      titles={session.state.titles}
      onOpen={session.open}
    />
  );
}
