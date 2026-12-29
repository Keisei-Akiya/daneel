import "./styles.css";
import { createSignal, For, onSettled, Show } from "solid-js";
import { listArtifacts, type ArtifactItem } from "./api";
import { ArtifactViewer } from "./viewer";

export function ArtifactGallery() {
  const [items, setItems] = createSignal<ArtifactItem[]>();
  const [chosen, setChosen] = createSignal<ArtifactItem>();
  const [error, setError] = createSignal("");

  onSettled(() => {
    void listArtifacts()
      .then(setItems)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : ""));
  });

  return (
    <section class="artifacts">
      <div class="artifacts-inner">
        <h1>アーティファクト</h1>
        <Show when={error()}>
          <p role="alert">{error()}</p>
        </Show>
        <Show when={items()?.length === 0}>
          <p class="artifacts-empty">アーティファクトはまだありません</p>
        </Show>
        <div class="artifacts-grid">
          <For each={items() ?? []}>
            {(item) => (
              <button type="button" aria-label="拡大する" onClick={() => setChosen(item)}>
                <img src={item.imageUrl} alt="生成結果" loading="lazy" />
              </button>
            )}
          </For>
        </div>
      </div>
      <Show when={chosen()}>
        {(item) => <ArtifactViewer item={item()} onClose={() => setChosen(undefined)} />}
      </Show>
    </section>
  );
}
