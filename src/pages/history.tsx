import { HistoryView, useThreadSession } from "@/modules/thread/client";

export default function HistoryPage() {
  const session = useThreadSession();
  return <HistoryView drafts={session.state.drafts} onOpen={session.open} />;
}
