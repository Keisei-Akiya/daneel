import { ChatApp } from "@/apps/web/chat-app";
import type { View } from "@/modules/thread/client";
import type { Props } from "./index.server";
import "@/platform/ui/styles.css";

export default function IndexPage(props: Props & { view?: View; threadId?: string }) {
  return <ChatApp renderedAt={props.renderedAt} view={props.view} threadId={props.threadId} />;
}
