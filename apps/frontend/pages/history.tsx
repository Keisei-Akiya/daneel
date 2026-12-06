import IndexPage from "./index";
import type { Props } from "./index.server";

export default function HistoryPage(props: Props) {
  return <IndexPage {...props} view="history" />;
}
