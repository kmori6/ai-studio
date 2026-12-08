import { checkResponse } from "../../lib/api";

export type AudioPair = { original: File; enhanced: File };

export async function enhanceAudio(
  file: File,
  bandwidth: string,
  signal: AbortSignal,
): Promise<AudioPair> {
  const body = new FormData();
  body.set("file", file);
  body.set("bandwidth", bandwidth);
  const response = await checkResponse(
    await fetch("/api/speech-enhancement/enhance", {
      method: "POST",
      body,
      signal,
    }),
  );
  const parts = await response.formData();
  const original = parts.get("original");
  const enhanced = parts.get("enhanced");
  if (!(original instanceof File) || !(enhanced instanceof File))
    throw new Error("処理前後の音声を受け取れませんでした。");
  return { original, enhanced };
}
