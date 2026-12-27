import { HistoryView, useThreadSession } from "@/modules/thread/client";

export function HistoryPage() {
  const session = useThreadSession();
  return <HistoryView drafts={session.state.drafts} onOpen={session.open} />;
}
