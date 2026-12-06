import IndexPage from "./index";
import type { Props } from "./index.server";

export default function SettingsPage(props: Props) {
  return <IndexPage {...props} view="settings" />;
}
