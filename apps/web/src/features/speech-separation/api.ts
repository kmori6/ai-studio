import { checkResponse } from "../../lib/api";

export async function separateAudio(file: File, signal: AbortSignal) {
  const body = new FormData();
  body.set("file", file);
  const response = await checkResponse(
    await fetch("/api/speech-separation/separate", {
      method: "POST",
      body,
      signal,
    }),
  );
  const parts = await response.formData();
  const first = parts.get("speaker-1");
  const second = parts.get("speaker-2");
  if (!(first instanceof File) || !(second instanceof File)) {
    throw new Error("分離した音声を受け取れませんでした。");
  }
  return [first, second] as const;
}
