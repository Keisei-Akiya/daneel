import { createSignal, onSettled, Show } from "solid-js";
import { XIcon } from "@/platform/ui/icons";
import type { ArtifactItem } from "./api";

export function ArtifactViewer(props: {
  item: ArtifactItem;
  onClose: () => void;
  onDelete: () => Promise<void>;
  onProfile: () => void;
}) {
  let dialog!: HTMLDialogElement;
  let body!: HTMLDivElement;
  const [confirming, setConfirming] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  const remove = () => {
    setBusy(true);
    setError("");
    void props.onDelete().catch((cause: unknown) => {
      setBusy(false);
      setError(cause instanceof Error ? cause.message : "");
    });
  };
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
        <Show
          when={confirming()}
          fallback={
            <div class="artifact-viewer-actions">
              <button type="button" onClick={props.onProfile}>
                プロファイルにする
              </button>
              <button type="button" onClick={() => setConfirming(true)}>
                削除
              </button>
            </div>
          }
        >
          <p class="artifact-viewer-question">この画像を削除しますか。元に戻せません。</p>
          <Show when={error()}>
            <p role="alert">{error()}</p>
          </Show>
          <div class="artifact-viewer-actions">
            <button type="button" onClick={() => setConfirming(false)}>
              キャンセル
            </button>
            <button type="button" class="danger" disabled={busy()} onClick={remove}>
              削除する
            </button>
          </div>
        </Show>
      </div>
    </dialog>
  );
}
