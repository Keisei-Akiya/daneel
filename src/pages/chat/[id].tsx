import { useParams } from "@void/solid";
import IndexPage from "@/pages/index";
import type { Props } from "@/pages/index.server";

export default function ChatPage(props: Props) {
  const params = useParams<{ id: string }>();
  return <IndexPage {...props} view="chat" threadId={params.id} />;
}
