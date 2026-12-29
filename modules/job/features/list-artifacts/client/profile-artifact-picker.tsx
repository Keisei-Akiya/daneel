import "./styles.css";
import { createSignal, For, onSettled, Show } from "solid-js";
import { XIcon } from "@/platform/ui/icons";
import { listArtifacts, type ArtifactItem } from "./api";

export function ProfileArtifactPicker(props: {
  onClose: () => void;
  onPick: (imageUrl: string) => void;
}) {
  let dialog!: HTMLDialogElement;
  let body!: HTMLDivElement;
  let sentinel!: HTMLDivElement;
  let observer: IntersectionObserver | undefined;
  const [items, setItems] = createSignal<ArtifactItem[]>([]);
  const [error, setError] = createSignal("");
  let next: string | null | undefined;
  let loading = false;
  const watch = () => {
    observer?.unobserve(sentinel);
    observer?.observe(sentinel);
  };
  const load = () => {
    if (loading || next === null) return;
    loading = true;
    setError("");
    void listArtifacts(next)
      .then((page) => {
        next = page.next;
        setItems((current) => [...current, ...page.artifacts]);
        loading = false;
        requestAnimationFrame(watch);
      })
      .catch((cause: unknown) => {
        loading = false;
        setError(cause instanceof Error ? cause.message : "");
      });
  };
  onSettled(() => {
    dialog.showModal();
    body.focus();
    observer = new IntersectionObserver(
      (entries) => entries.some((entry) => entry.isIntersecting) && load(),
    );
    watch();
    return () => observer?.disconnect();
  });
  return (
    <dialog
      class="profile-artifact-picker"
      aria-label="アーティファクトを選択"
      ref={(element) => (dialog = element)}
      onClose={props.onClose}
      onClick={(event) => event.target === dialog && dialog.close()}
    >
      <div class="profile-artifact-picker-body" ref={(element) => (body = element)} tabindex={-1}>
        <div class="profile-artifact-picker-head">
          <h2>アーティファクトから選ぶ</h2>
          <button type="button" aria-label="閉じる" onClick={() => dialog.close()}>
            <XIcon size={20} />
          </button>
        </div>
        <Show when={error()}>
          <p role="alert">{error()}</p>
          <button type="button" onClick={load}>
            再読み込み
          </button>
        </Show>
        <Show when={items().length === 0 && next === null}>
          <p>アーティファクトはありません。</p>
        </Show>
        <div class="profile-artifact-grid">
          <For each={items()}>
            {(item) => (
              <button
                type="button"
                aria-label="この画像を選ぶ"
                onClick={() => {
                  props.onPick(item.imageUrl);
                  dialog.close();
                }}
              >
                <img src={item.imageUrl} alt="生成結果" loading="lazy" />
              </button>
            )}
          </For>
        </div>
        <div class="artifacts-sentinel" ref={(element) => (sentinel = element)} />
      </div>
    </dialog>
  );
}
