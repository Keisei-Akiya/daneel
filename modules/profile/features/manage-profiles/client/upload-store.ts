import { createSignal } from "solid-js";
import { uploadProfile } from "./upload-api";

export const createProfileUpload = () => {
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal("");
  const submit = async (form: FormData) => {
    setLoading(true);
    setError("");
    try {
      const response = await uploadProfile(form);
      if (!response.ok)
        throw new Error("アップロードに失敗しました。入力と画像を確認してください。");
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "アップロードに失敗しました。");
      return false;
    } finally {
      setLoading(false);
    }
  };
  return { loading, error, submit };
};
