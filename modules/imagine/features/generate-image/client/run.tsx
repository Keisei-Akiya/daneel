import "./styles.css";
import { createEffect, createSignal, For, Show, untrack } from "solid-js";
import type { SlotImage, SlotImages } from "@/modules/imagine/domain";
import type { RecipeListItem } from "@/packages/contracts/recipe";
import { readJob, startJob, type JobView } from "./api";
import { toPng } from "./png";

const POLL_MS = 3000;

const previewUrl = (image: SlotImage) =>
  image.kind === "device" ? URL.createObjectURL(image.file) : image.url;

const loadImage = async (image: SlotImage): Promise<Blob> => {
  if (image.kind === "device") return image.file;
  const res = await globalThis.fetch(image.url);
  if (!res.ok) throw new Error("プロファイルの画像を読み込めませんでした。");
  return res.blob();
};

export function RecipeRunCard(props: {
  recipes: readonly RecipeListItem[];
  recipeName: string;
  text: string;
  started: boolean;
  images?: SlotImages | undefined;
  onPickProfile: (slot: string, images: SlotImages) => void;
  onStarted: (jobId: string) => void;
}) {
  const inherited = untrack(() => props.images ?? {});
  const [images, setImages] = createSignal<SlotImages>(inherited);
  const [previews, setPreviews] = createSignal<Record<string, string>>(
    Object.fromEntries(Object.entries(inherited).map(([slot, image]) => [slot, previewUrl(image)])),
  );
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  const slots = () => {
    const recipe = props.recipes.find((item) => item.name === props.recipeName);
    return recipe?.validation === 1 ? recipe.slots : undefined;
  };
  const ready = () => !!slots()?.every((slot) => slot.min === 0 || slot.name in images());

  const pick = (slot: string, file: File | undefined) => {
    if (!file) return;
    const image: SlotImage = { kind: "device", file };
    setImages((current) => ({ ...current, [slot]: image }));
    setPreviews((current) => ({ ...current, [slot]: previewUrl(image) }));
  };

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const blobs = await Promise.all(
        Object.entries(images()).map(
          async ([slot, image]) => [slot, await toPng(await loadImage(image))] as const,
        ),
      );
      props.onStarted(await startJob(props.recipeName, props.text, Object.fromEntries(blobs)));
    } catch (cause) {
      setError(`生成を始められませんでした ${cause instanceof Error ? cause.message : ""}`);
      setBusy(false);
    }
  };

  return (
    <div class="plugin-result">
      <div class="result-head">{props.recipeName}</div>
      <Show when={slots()} fallback={<span class="result-note">このレシピは使えません。</span>}>
        <form class="recipe-run" onSubmit={submit}>
          <For each={slots()}>
            {(slot) => (
              <div class="slot-field">
                <label class="slot">
                  <span>{slot.label}</span>
                  <span class="slot-drop">
                    <Show
                      when={previews()[slot.name]}
                      fallback={
                        props.started ? "画像は再読み込み後は表示できません" : "＋ 画像を選ぶ"
                      }
                    >
                      {(url) => <img src={url()} alt={`${slot.label}のプレビュー`} />}
                    </Show>
                  </span>
                  <input
                    class="sr-only"
                    type="file"
                    accept="image/*"
                    disabled={props.started}
                    onChange={(e) => pick(slot.name, e.currentTarget.files?.[0])}
                  />
                </label>
                <Show when={!props.started}>
                  <button
                    type="button"
                    class="recipe-choice"
                    onClick={() => props.onPickProfile(slot.name, images())}
                  >
                    プロファイルから選ぶ
                  </button>
                </Show>
              </div>
            )}
          </For>
          <Show when={!props.started}>
            <button type="submit" class="recipe-choice" disabled={!ready() || busy()}>
              {busy() ? "送信中…" : "生成"}
            </button>
          </Show>
          <Show when={error()}>
            <span class="result-note" role="alert">
              {error()}
            </span>
          </Show>
        </form>
      </Show>
    </div>
  );
}

export function RecipeJobCard(props: { recipeName: string; jobId: string }) {
  const [job, setJob] = createSignal<JobView | undefined>(undefined);
  const finished = () => job()?.status === "done" || job()?.status === "failed";

  createEffect(
    () => props.jobId,
    (jobId) => {
      if (!jobId) return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let stopped = false;
      const poll = async () => {
        const next = await readJob(jobId);
        if (stopped) return;
        if (next) setJob(next);
        if (next?.status !== "done" && next?.status !== "failed") timer = setTimeout(poll, POLL_MS);
      };
      void poll();
      return () => {
        stopped = true;
        clearTimeout(timer);
      };
    },
  );

  return (
    <div class="plugin-result">
      <div class="result-head">{props.recipeName} の生成</div>
      <Show when={!finished()}>
        <span class="result-note" role="status">
          生成中…（数分かかることがあります）
        </span>
      </Show>
      <Show when={job()?.status === "failed"}>
        <span class="result-note" role="alert">
          生成に失敗しました {job()?.error}
        </span>
      </Show>
      <Show when={job()?.deleted}>
        <span class="result-note">削除済み</span>
      </Show>
      <Show when={job()?.imageUrl}>
        {(url) => (
          <img class="generated-image" src={url()} alt={`${props.recipeName} の生成結果`} />
        )}
      </Show>
    </div>
  );
}
