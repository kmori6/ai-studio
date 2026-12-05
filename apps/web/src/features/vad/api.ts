import { checkResponse } from "../../lib/api";

export type Segment = { start: number; end: number };
export type Analysis = {
  duration: number;
  waveform: [number, number][];
  segments: Segment[];
};

export async function analyzeAudio(
  file: File,
  threshold: number,
  signal: AbortSignal,
): Promise<Analysis> {
  if (file.size > 32 * 1024 * 1024) {
    throw new Error("音声ファイルは 32 MB 以下にしてください。");
  }
  const body = new FormData();
  body.append("file", file);
  body.append("threshold", String(threshold));
  const reply = await checkResponse(
    await fetch("/api/vad/analyze", { method: "POST", body, signal }),
  );
  return reply.json();
}

export function activitySocket(threshold: number) {
  const url = new URL("/api/vad/stream", location.href);
  url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
  url.searchParams.set("threshold", String(threshold));
  return new WebSocket(url);
}
