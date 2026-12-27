import { useParams } from "@tanstack/solid-router";
import { Conversation } from "@/modules/thread/client";

export const HomePage = () => <Conversation />;

export function ChatPage() {
  const params = useParams({ strict: false });
  return <Conversation threadId={(params() as { id?: string }).id} />;
}
