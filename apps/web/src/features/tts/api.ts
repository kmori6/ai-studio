import { checkResponse } from "../../lib/api";

export async function synthesizeAudio(body: FormData, signal: AbortSignal) {
  const response = await checkResponse(
    await fetch("/api/tts/synthesize", { method: "POST", body, signal }),
  );
  return {
    file: new File([await response.blob()], "irodori.wav", {
      type: "audio/wav",
    }),
    seed: response.headers.get("x-irodori-seed"),
    watermarked: response.headers.get("x-irodori-watermarked") === "true",
  };
}
