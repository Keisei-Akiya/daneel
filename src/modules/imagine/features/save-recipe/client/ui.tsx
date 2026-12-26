import type { createRecipeUpload } from "./store";

export function RecipeUpload(props: { upload: ReturnType<typeof createRecipeUpload> }) {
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
          await props.upload.upload(file);
          input.value = "";
        }}
      />
      <p role="status">{props.upload.status()}</p>
    </>
  );
}
