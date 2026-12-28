export const uploadProfile = (form: FormData) =>
  globalThis.fetch("/api/profiles", { method: "POST", body: form });
