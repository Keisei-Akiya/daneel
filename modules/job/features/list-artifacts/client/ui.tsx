import "./styles.css";
import { createSignal, For, onSettled, Show } from "solid-js";
import { listArtifacts, type ArtifactItem } from "./api";
import { ArtifactViewer } from "./viewer";

export function ArtifactGallery(props: {
  onDelete: (jobId: string) => Promise<void>;
  onProfile: (imageUrl: string) => void;
}) {
  const [items, setItems] = createSignal<ArtifactItem[]>();
  const [chosen, setChosen] = createSignal<ArtifactItem>();
  const [error, setError] = createSignal("");

  let sentinel!: HTMLDivElement;
  let observer: IntersectionObserver | undefined;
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
        setItems((current) => [...(current ?? []), ...page.artifacts]);
        loading = false;
        requestAnimationFrame(watch);
      })
      .catch((cause: unknown) => {
        loading = false;
        setError(cause instanceof Error ? cause.message : "");
      });
  };

  onSettled(() => {
    observer = new IntersectionObserver(
      (entries) => entries.some((entry) => entry.isIntersecting) && load(),
    );
    watch();
    return () => observer?.disconnect();
  });

  const remove = async (jobId: string) => {
    await props.onDelete(jobId);
    setItems((current) => current?.filter((item) => item.jobId !== jobId));
    setChosen(undefined);
  };

  return (
    <section class="artifacts">
      <div class="artifacts-inner">
        <h1>アーティファクト</h1>
        <Show when={error()}>
          <p role="alert">{error()}</p>
          <button type="button" class="artifacts-retry" onClick={load}>
            再読み込み
          </button>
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
        <div ref={(element) => (sentinel = element)} class="artifacts-sentinel" />
      </div>
      <Show when={chosen()}>
        {(item) => (
          <ArtifactViewer
            item={item()}
            onClose={() => setChosen(undefined)}
            onDelete={() => remove(item().jobId)}
            onProfile={() => props.onProfile(item().imageUrl)}
          />
        )}
      </Show>
    </section>
  );
}
