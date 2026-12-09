import { checkResponse } from "../../lib/api";

export type VideoMode = "local" | "cloud";

export async function generateVideo(
  mode: VideoMode,
  body: FormData,
  signal: AbortSignal,
) {
  const response = await checkResponse(
    await fetch(`/api/video-generation/${mode}`, {
      method: "POST",
      body,
      signal,
    }),
  );
  const video = await response.blob();
  if (video.type !== "video/mp4" || !video.size) {
    throw new Error("MP4 動画を取得できませんでした。");
  }
  return {
    file: new File([video], "generated-video.mp4", { type: "video/mp4" }),
    seed: response.headers.get("x-video-seed"),
  };
}
