import { checkResponse } from "../../lib/api";

export type ImageMode = "local" | "cloud";

export async function generateImage(
  mode: ImageMode,
  body: FormData,
  signal: AbortSignal,
) {
  const response = await checkResponse(
    await fetch(`/api/image-generation/${mode}`, {
      method: "POST",
      body,
      signal,
    }),
  );
  const image = await response.blob();
  if (image.type !== "image/png")
    throw new Error("PNG 画像を取得できませんでした。");
  return {
    file: new File([image], "generated.png", { type: "image/png" }),
    seed: response.headers.get("X-Image-Seed"),
  };
}
