import { HomeIcon, ImagesIcon } from "@/platform/ui/icons";

export function BottomNav(props: {
  current: "home" | "artifacts" | undefined;
  onHome: () => void;
  onArtifacts: () => void;
}) {
  return (
    <nav class="bottom-nav" aria-label="画面の切り替え">
      <button
        type="button"
        aria-current={props.current === "home" ? "page" : undefined}
        onClick={() => props.onHome()}
      >
        <HomeIcon size={22} />
        ホーム
      </button>
      <button
        type="button"
        aria-current={props.current === "artifacts" ? "page" : undefined}
        onClick={() => props.onArtifacts()}
      >
        <ImagesIcon size={22} />
        アーティファクト
      </button>
    </nav>
  );
}
