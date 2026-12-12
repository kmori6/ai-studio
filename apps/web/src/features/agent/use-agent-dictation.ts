import { useEffect, useRef, useState } from "react";
import { checkResponse } from "../../lib/api";
import {
  attachMicrophone,
  captureMicrophone,
  stopTracks,
} from "../../lib/microphone";

const sampleRate = 24_000;
const bytesPerSecond = sampleRate * 2;
const maxRecordingBytes = 120 * bytesPerSecond;
const emptyWaveform: number[] = Array(26).fill(0);
const bytesPerBar = (bytesPerSecond * 40) / 1_000;

function audioPeaks(pcm: ArrayBuffer) {
  const samples = new DataView(pcm);
  const peaks: number[] = [];
  for (let start = 0; start < samples.byteLength; start += bytesPerBar) {
    const end = Math.min(start + bytesPerBar, samples.byteLength);
    let peak = 0;
    for (let offset = start; offset < end; offset += 2) {
      peak = Math.max(peak, Math.abs(samples.getInt16(offset, true)));
    }
    peaks.push(peak / 32_768);
  }
  return peaks;
}

export function useAgentDictation(
  open: boolean,
  onText: (text: string) => void,
  onError: (message: string) => void,
) {
  const [state, setState] = useState<
    "idle" | "preparing" | "recording" | "finishing"
  >("idle");
  const [waveform, setWaveform] = useState(emptyWaveform);
  const active = useRef<AbortController | null>(null);
  const stopRecording = useRef<(() => void) | null>(null);

  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (!open) active.current?.abort();
  }, [open]);

  async function start(prefix: string) {
    if (active.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    setWaveform(emptyWaveform);
    setState("preparing");
    let context: AudioContext | undefined;
    let microphone: MediaStream | undefined;
    const recorded = Promise.withResolvers<void>();
    const cancel = () => recorded.reject(signal.reason);
    const chunks: ArrayBuffer[] = [];
    let size = 0;

    try {
      context = new AudioContext({ sampleRate });
      await context.resume();
      signal.throwIfAborted();
      microphone = await captureMicrophone();
      signal.throwIfAborted();
      const flush = await attachMicrophone(
        context,
        microphone,
        (pcm) => {
          const remaining = maxRecordingBytes - size;
          if (signal.aborted || remaining === 0) return;
          const chunk =
            pcm.byteLength > remaining ? pcm.slice(0, remaining) : pcm;
          chunks.push(chunk);
          size += chunk.byteLength;
          const peaks = audioPeaks(chunk);
          setWaveform((previous) =>
            [...previous, ...peaks].slice(-emptyWaveform.length),
          );
          if (size === maxRecordingBytes) stopRecording.current?.();
        },
        recorded.resolve,
      );
      signal.throwIfAborted();
      for (const track of microphone.getAudioTracks()) {
        track.addEventListener(
          "ended",
          () => recorded.reject(new Error("マイクの接続が切れました。")),
          { once: true, signal },
        );
      }
      stopRecording.current = () => {
        stopRecording.current = null;
        setState("finishing");
        flush();
        stopTracks(microphone);
      };
      signal.addEventListener("abort", cancel, { once: true });
      setState("recording");
      await recorded.promise;
      await context.close().catch(() => {});
      context = undefined;
      signal.throwIfAborted();
      if (size < bytesPerSecond / 10) return;

      const response = await checkResponse(
        await fetch("/api/agent/dictation", {
          method: "POST",
          body: new Blob(chunks, { type: "application/octet-stream" }),
          signal,
        }),
      );
      const { text }: { text: string } = await response.json();
      if (text && !signal.aborted) onText(prefix + text);
    } catch (error) {
      if (!signal.aborted) {
        onError(
          error instanceof Error ? error.message : "音声入力に失敗しました。",
        );
      }
    } finally {
      signal.removeEventListener("abort", cancel);
      stopTracks(microphone);
      await context?.close().catch(() => {});
      if (active.current === controller) {
        active.current = null;
        stopRecording.current = null;
        setState("idle");
      }
    }
  }

  return {
    state,
    waveform,
    start,
    stop: () => stopRecording.current?.(),
  };
}
