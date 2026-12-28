import "./styles.css";
import { createEffect, createSignal, For, Show } from "solid-js";
import type { RecipeListItem } from "@/packages/contracts/recipe";
import { readJob, startJob, type JobView } from "./api";
import { toPng } from "./png";

const POLL_MS = 3000;

export function RecipeRunCard(props: {
  recipes: readonly RecipeListItem[];
  recipeName: string;
  text: string;
  started: boolean;
  onStarted: (jobId: string) => void;
}) {
  const [files, setFiles] = createSignal<Record<string, File>>({});
  const [previews, setPreviews] = createSignal<Record<string, string>>({});
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  const slots = () => {
    const recipe = props.recipes.find((item) => item.name === props.recipeName);
    return recipe?.validation === 1 ? recipe.slots : undefined;
  };
  const ready = () => !!slots()?.every((slot) => slot.min === 0 || slot.name in files());

  const pick = (slot: string, file: File | undefined) => {
    if (!file) return;
    setFiles((current) => ({ ...current, [slot]: file }));
    setPreviews((current) => ({ ...current, [slot]: URL.createObjectURL(file) }));
  };

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const images = await Promise.all(
        Object.entries(files()).map(async ([slot, file]) => [slot, await toPng(file)] as const),
      );
      props.onStarted(await startJob(props.recipeName, props.text, Object.fromEntries(images)));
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
      <Show when={job()?.imageUrl}>
        {(url) => (
          <img class="generated-image" src={url()} alt={`${props.recipeName} の生成結果`} />
        )}
      </Show>
    </div>
  );
}
