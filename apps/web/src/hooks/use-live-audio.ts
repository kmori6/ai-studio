import { useEffect, useRef, useState } from "react";
import {
  attachMicrophone,
  captureMicrophone,
  stopTracks,
} from "../lib/microphone";

export type WaveformPeaks = [number, number][];

type Call = {
  context: AudioContext;
  streams: MediaStream[];
  socket?: WebSocket;
  timer?: number;
  samplesSent: number;
};

type Message<T> =
  | { type: "ready" }
  | ({ type: "activity" | "projection" | "diarization" } & T)
  | { type: "error"; message?: string };

function release(call: Call) {
  window.clearTimeout(call.timer);
  call.socket?.close();
  for (const stream of call.streams) stopTracks(stream);
  void call.context.close().catch(() => {});
}

const HISTORY_BINS = 400;
const SAMPLES_PER_BIN = 160;

function addWaveform(
  previous: WaveformPeaks[],
  pcm: ArrayBuffer,
  channels: number,
) {
  const data = new DataView(pcm);
  return Array.from({ length: channels }, (_, channel) => {
    const peaks = [...(previous[channel] ?? [])];
    for (
      let offset = 0;
      offset < data.byteLength;
      offset += SAMPLES_PER_BIN * channels * 2
    ) {
      let min = 0;
      let max = 0;
      const end = Math.min(
        data.byteLength,
        offset + SAMPLES_PER_BIN * channels * 2,
      );
      for (let i = offset + channel * 2; i < end; i += channels * 2) {
        const sample = data.getInt16(i, true) / 32768;
        min = Math.min(min, sample);
        max = Math.max(max, sample);
      }
      peaks.push([min, max]);
    }
    return peaks.slice(-HISTORY_BINS);
  });
}

type Input = { primary?: string; secondary?: string; stereo?: boolean };

export function useLiveAudio<T>(
  service: string,
  eventType: "activity" | "projection" | "diarization",
  connectionTimeout = 40_000,
) {
  const active = useRef<Call | null>(null);
  const [phase, setPhase] = useState<"idle" | "starting" | "listening">("idle");
  const [result, setResult] = useState<T | null>(null);
  const [waveforms, setWaveforms] = useState<WaveformPeaks[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");

  useEffect(
    () => () => {
      if (active.current) release(active.current);
      active.current = null;
    },
    [],
  );

  function stop() {
    const call = active.current;
    active.current = null;
    if (call) release(call);
    setPhase("idle");
    setResult(null);
    setWaveforms([]);
    setElapsed(0);
  }

  async function start(connect: () => WebSocket, input: Input = {}) {
    if (active.current) return;
    setError("");
    let context: AudioContext;
    try {
      context = new AudioContext({
        sampleRate: 16_000,
        latencyHint: "interactive",
      });
    } catch {
      setError("このブラウザでは 16 kHz のマイク処理を開始できませんでした。");
      return;
    }
    const call: Call = { context, streams: [], samplesSent: 0 };
    active.current = call;
    setPhase("starting");

    function fail(message: string) {
      if (active.current !== call) return;
      stop();
      setError(message);
    }

    try {
      const resumed = context.resume();
      void resumed.catch(() => {});
      const addStream = async (deviceId?: string) => {
        const stream = await captureMicrophone(deviceId);
        if (active.current !== call) {
          stopTracks(stream);
          return;
        }
        call.streams.push(stream);
        for (const track of stream.getAudioTracks()) {
          track.addEventListener("ended", () =>
            fail("マイクの接続が切れました。"),
          );
        }
        return stream;
      };
      const media = await addStream(input.primary);
      if (!media) return;
      const secondary = input.secondary
        ? await addStream(input.secondary)
        : undefined;
      if (active.current !== call) return;
      await resumed;
      if (active.current !== call) return;
      let ready = false;
      const channels = input.stereo ? 2 : 1;
      await attachMicrophone(
        context,
        media,
        (data) => {
          if (active.current !== call) return;
          setWaveforms((previous) => addWaveform(previous, data, channels));
          const socket = call.socket;
          if (!ready || socket?.readyState !== WebSocket.OPEN) return;
          if (socket.bufferedAmount > 32_000) {
            fail("音声の送信が遅れています。接続し直してください。");
            return;
          }
          socket.send(data);
          call.samplesSent += data.byteLength / (channels * 2);
          setElapsed(call.samplesSent / context.sampleRate);
        },
        undefined,
        input.stereo ? { secondary } : undefined,
      );
      if (active.current !== call) return;
      const socket = connect();
      call.socket = socket;
      call.timer = window.setTimeout(
        () => fail(`${service} に接続できませんでした。`),
        connectionTimeout,
      );
      socket.onmessage = ({ data }) => {
        if (active.current !== call || typeof data !== "string") return;
        let event: Message<T>;
        try {
          event = JSON.parse(data) as Message<T>;
        } catch {
          fail(`${service} の応答を読み取れませんでした。`);
          return;
        }
        if (event.type === "ready") {
          window.clearTimeout(call.timer);
          setWaveforms([]);
          ready = true;
          setPhase("listening");
        } else if (event.type === eventType) {
          setResult(event);
        } else if (event.type === "error") {
          fail(event.message || `${service} の処理に失敗しました。`);
        }
      };
      socket.onerror = () => fail(`${service} と通信できませんでした。`);
      socket.onclose = () => fail(`${service} との接続が切れました。`);
    } catch (cause) {
      fail(
        cause instanceof Error
          ? cause.message
          : "マイク判定を開始できませんでした。",
      );
    }
  }

  return { phase, result, waveforms, elapsed, error, start, stop };
}
