import { checkResponse } from "../../lib/api";

type Pair = [number, number];
export type Projection = {
  time: number;
  p_now: Pair;
  p_future: Pair;
  vad: Pair;
  p_bins: [number[], number[]];
  p_bins_now: Pair;
  p_bins_future: Pair;
};

export type Analysis = {
  duration: number;
  waveforms: [Pair[], Pair[]];
  frames: Projection[];
};

export async function analyzeAudio(
  file: File,
  signal: AbortSignal,
): Promise<Analysis> {
  if (file.size > 32 * 1024 * 1024) {
    throw new Error("音声ファイルは 32 MB 以下にしてください。");
  }
  const body = new FormData();
  body.append("file", file);
  const response = await checkResponse(
    await fetch("/api/vap/analyze", {
      method: "POST",
      body,
      signal,
    }),
  );
  return response.json();
}

export function projectionSocket() {
  const url = new URL("/api/vap/stream", location.href);
  url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
  return new WebSocket(url);
}
