import { Conversation, type ConversationRouteProps } from "./features/conversation/client/ui";
import { HistoryView } from "./features/view-history/client/ui";
import { RecentThreads } from "./features/view-history/client/recent-threads";

export function ChatApp(props: ConversationRouteProps) {
  return <Conversation {...props} history={HistoryView} recent={RecentThreads} />;
}
