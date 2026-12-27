import { createSignal } from "solid-js";
import { putRecipe } from "./api";

export function createRecipeUpload() {
  const [status, setStatus] = createSignal("");
  const upload = async (file: File) => {
    setStatus("送信中");
    const result = await putRecipe(await file.text());
    setStatus(result.ok ? `登録しました: ${result.name}` : `失敗: ${result.messages.join(" / ")}`);
  };
  return { status, upload };
}
