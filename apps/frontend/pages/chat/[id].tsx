import { useParams } from "@void/solid";
import IndexPage from "../index";
import type { Props } from "../index.server";

export default function ChatPage(props: Props) {
  const params = useParams<{ id: string }>();
  return <IndexPage {...props} view="chat" threadId={params.id} />;
}
