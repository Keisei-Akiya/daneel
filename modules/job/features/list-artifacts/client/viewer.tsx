import { onSettled } from "solid-js";
import { XIcon } from "@/platform/ui/icons";
import type { ArtifactItem } from "./api";

export function ArtifactViewer(props: { item: ArtifactItem; onClose: () => void }) {
  let dialog!: HTMLDialogElement;
  let body!: HTMLDivElement;
  onSettled(() => {
    dialog.showModal();
    body.focus();
  });

  return (
    <dialog
      ref={(element) => (dialog = element)}
      class="artifact-viewer"
      aria-label="アーティファクトの拡大"
      onClose={() => props.onClose()}
      onClick={(event) => event.target === dialog && dialog.close()}
    >
      <div ref={(element) => (body = element)} class="artifact-viewer-body" tabindex={-1}>
        <div class="artifact-viewer-bar">
          <button type="button" aria-label="閉じる" onClick={() => dialog.close()}>
            <XIcon size={20} />
          </button>
        </div>
        <img src={props.item.imageUrl} alt="拡大した生成結果" />
      </div>
    </dialog>
  );
}
