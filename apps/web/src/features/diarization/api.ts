import type { WaveformPeaks } from "../../hooks/use-live-audio";
import { checkResponse } from "../../lib/api";

export type Segment = { speaker: number; start: number; end: number };
export type Analysis = {
  duration: number;
  waveform: WaveformPeaks;
  segments: Segment[];
};
export type LiveResult = { until: number; segments: Segment[] };

export const latencyModes = [
  { value: "low", label: "1.04 秒（標準）" },
  { value: "very_low", label: "0.64 秒" },
  { value: "ultra_low", label: "0.32 秒" },
] as const;

export type Latency = (typeof latencyModes)[number]["value"];

export async function analyzeAudio(
  file: File,
  signal: AbortSignal,
): Promise<Analysis> {
  if (file.size > 32 * 1024 * 1024) {
    throw new Error("音声ファイルは 32 MB 以下にしてください。");
  }
  const body = new FormData();
  body.set("file", file);
  const response = await checkResponse(
    await fetch("/api/diarization/analyze", { method: "POST", body, signal }),
  );
  return response.json();
}

export function diarizationSocket(latency: Latency) {
  const url = new URL("/api/diarization/stream", location.href);
  url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
  url.searchParams.set("latency", latency);
  return new WebSocket(url);
}
