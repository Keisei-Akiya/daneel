import { putRecipe } from "./api";

export function RecipeUpload(props: { status: string; onStatus: (status: string) => void }) {
  return (
    <>
      <input
        type="file"
        accept="application/json,.json"
        aria-label="Recipe JSON"
        onChange={async (e) => {
          const input = e.currentTarget;
          const file = input.files?.[0];
          if (!file) return;
          props.onStatus("送信中");
          const result = await putRecipe(await file.text());
          props.onStatus(
            result.ok ? `登録しました: ${result.name}` : `失敗: ${result.messages.join(" / ")}`,
          );
          input.value = "";
        }}
      />
      <p role="status">{props.status}</p>
    </>
  );
}
