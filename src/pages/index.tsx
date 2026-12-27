import { Conversation } from "@/modules/thread/client";
import type { Props } from "./index.server";

export default function IndexPage(props: Props & { threadId?: string }) {
  return (
    <>
      <Conversation threadId={props.threadId} />
      <span class="sr-only" data-testid="rendered-at">
        {props.renderedAt?.toISOString()}
      </span>
    </>
  );
}
