import { checkResponse } from "../../lib/api";
import { decodeFile, encodeMonoWav } from "../../lib/audio-input";

export type Preset = "quality" | "low_latency";

export const outputFileName = "meanvc2.wav";
export const duration = { source: 60, reference: 10 } as const;
export type AudioRole = keyof typeof duration;

export async function readAudio(file: File, role: AudioRole) {
  const audio = await decodeFile(file);
  const min = role === "reference" ? 1 : 0.5;
  if (audio.duration < min || audio.duration > duration[role]) {
    const label = role === "reference" ? "参照音声" : "入力音声";
    throw new Error(
      `${label}は ${min}〜${duration[role]} 秒で指定してください。`,
    );
  }
  return audio;
}

export async function convertFile(
  source: AudioBuffer,
  reference: AudioBuffer,
  preset: Preset,
  signal: AbortSignal,
) {
  const body = new FormData();
  body.set("source", encodeMonoWav(source, "source.wav"));
  body.set("reference", encodeMonoWav(reference, "reference.wav"));
  body.set("preset", preset);
  const response = await checkResponse(
    await fetch("/api/voice-conversion/convert", {
      method: "POST",
      body,
      signal,
    }),
  );
  const blob = await response.blob();
  return new File([blob], outputFileName, { type: "audio/wav" });
}
