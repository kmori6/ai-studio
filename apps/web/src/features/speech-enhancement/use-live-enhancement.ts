import { useEffect, useRef, useState } from "react";
import type { WaveformPeaks } from "../../hooks/use-live-audio";
import { decodeFile, encodeMonoWav } from "../../lib/audio-input";
import { captureMicrophone, stopTracks } from "../../lib/microphone";
import type { AudioPair } from "./api";
import recorderUrl from "./audio-pair.worklet.js?url&no-inline";
import { createGigaEdgeNode, type GigaEdgeModel } from "./gigaedge";

const maxSeconds = 60;
export const waveformBins = 80;

type Chunk = { type: "audio"; original: Float32Array; enhanced: Float32Array };
type Call = {
  context: AudioContext;
  chunks: Chunk[];
  samples: number;
  media?: MediaStream;
  fileSource?: AudioBufferSourceNode;
  enhancer?: Awaited<ReturnType<typeof createGigaEdgeNode>>;
  recorder?: AudioWorkletNode;
  monitor?: GainNode;
  finishTimer?: number;
};

function release(call: Call) {
  window.clearTimeout(call.finishTimer);
  stopTracks(call.media);
  call.recorder?.port.close();
  call.enhancer?.destroy();
  void call.context.close().catch(() => {});
}

function collect(call: Call, track: keyof AudioPair) {
  const buffer = call.context.createBuffer(
    1,
    call.samples,
    call.context.sampleRate,
  );
  const samples = buffer.getChannelData(0);
  let offset = 0;
  for (const chunk of call.chunks) {
    samples.set(chunk[track], offset);
    offset += chunk[track].length;
  }
  return encodeMonoWav(buffer, `${track}.wav`);
}

function addPeak(peaks: WaveformPeaks, samples: Float32Array): WaveformPeaks {
  let min = 0;
  let max = 0;
  for (const sample of samples) {
    min = Math.min(min, sample);
    max = Math.max(max, sample);
  }
  return [...peaks.slice(1 - waveformBins), [min, max]];
}

export function useLiveEnhancement() {
  const current = useRef<Call | null>(null);
  const monitoring = useRef(false);
  const [phase, setPhase] = useState<
    "idle" | "starting" | "running" | "finishing"
  >("idle");
  const [monitorEnabled, setMonitorEnabled] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [waveforms, setWaveforms] = useState<[WaveformPeaks, WaveformPeaks]>([
    [],
    [],
  ]);
  const [result, setResult] = useState<AudioPair | null>(null);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState(false);

  useEffect(
    () => () => {
      const call = current.current;
      current.current = null;
      if (call) release(call);
    },
    [],
  );

  function end(call: Call, message = "") {
    if (current.current !== call) return;
    current.current = null;
    release(call);
    setPhase("idle");
    setError(message);
  }

  function finish(call: Call) {
    if (current.current !== call || call.finishTimer !== undefined) return;
    if (!call.recorder) {
      end(call);
      return;
    }
    setPhase("finishing");
    stopTracks(call.media);
    // Leave time for the final enhanced samples in GigaEdge's output buffer.
    call.finishTimer = window.setTimeout(
      () => call.recorder?.port.postMessage("finish"),
      200,
    );
  }

  function stop() {
    const call = current.current;
    if (!call) return;
    if (call.recorder) call.fileSource?.stop();
    finish(call);
  }

  function monitor(enabled: boolean) {
    monitoring.current = enabled;
    setMonitorEnabled(enabled);
    const call = current.current;
    call?.monitor?.gain.setTargetAtTime(
      enabled ? 1 : 0,
      call.context.currentTime,
      0.015,
    );
  }

  async function start(
    file: File | null,
    model: GigaEdgeModel,
    normalization: boolean,
  ) {
    if (current.current) return;
    setError("");
    setResult(null);
    setWarning(false);
    setElapsed(0);
    setWaveforms([[], []]);
    let context: AudioContext;
    try {
      context = new AudioContext({
        sampleRate: 48000,
        latencyHint: "interactive",
      });
    } catch {
      setError("このブラウザでは 48 kHz の音声処理を開始できませんでした。");
      return;
    }
    if (!context.audioWorklet) {
      void context.close();
      setError(
        "ストリーミングを使うには localhost または HTTPS で開いてください。",
      );
      return;
    }
    const call: Call = { context, samples: 0, chunks: [] };
    current.current = call;
    setPhase("starting");

    try {
      const resumed = context.resume();
      void resumed.catch(() => {});
      let input: AudioNode;
      if (file) {
        const audio = await decodeFile(file, context.sampleRate);
        if (current.current !== call) return;
        if (audio.duration < 0.1)
          throw new Error("音声は 0.1 秒以上にしてください。");
        if (audio.duration > maxSeconds)
          throw new Error("音声は 60 秒以内にしてください。");
        const source = context.createBufferSource();
        source.buffer = audio;
        source.onended = () => finish(call);
        call.fileSource = source;
        input = source;
      } else {
        const media = await captureMicrophone(undefined, true);
        if (current.current !== call) {
          stopTracks(media);
          return;
        }
        call.media = media;
        for (const track of media.getAudioTracks()) {
          track.addEventListener("ended", () =>
            end(call, "マイクとの接続が切れました。"),
          );
        }
        input = context.createMediaStreamSource(media);
      }
      await resumed;
      if (current.current !== call) return;
      await context.audioWorklet.addModule(recorderUrl);
      if (current.current !== call) return;
      const enhancer = await createGigaEdgeNode(context, model, normalization);
      if (current.current !== call) {
        enhancer.destroy();
        return;
      }
      call.enhancer = enhancer;
      enhancer.addEventListener("low_performance", () => {
        if (current.current === call) setWarning(true);
      });
      enhancer.addEventListener("destroyed", () =>
        end(call, "GigaEdge の処理が停止しました。"),
      );

      const recorder = new AudioWorkletNode(context, "studio-audio-pair", {
        numberOfInputs: 2,
        channelCount: 1,
        channelCountMode: "explicit",
        processorOptions: { maxSeconds },
      });
      call.recorder = recorder;
      recorder.onprocessorerror = () =>
        end(call, "音声を記録できませんでした。");
      recorder.port.onmessage = ({
        data,
      }: MessageEvent<Chunk | { type: "done" }>) => {
        if (current.current !== call) return;
        if (data.type === "done") {
          if (call.samples < context.sampleRate / 10) {
            end(call, "音声は 0.1 秒以上にしてください。");
            return;
          }
          const original = collect(call, "original");
          const enhanced = collect(call, "enhanced");
          end(call);
          setResult({ original, enhanced });
          return;
        }
        call.samples += data.original.length;
        call.chunks.push(data);
        setElapsed(call.samples / context.sampleRate);
        setWaveforms(([original, enhanced]) => [
          addPeak(original, data.original),
          addPeak(enhanced, data.enhanced),
        ]);
      };

      const gain = context.createGain();
      gain.gain.value = monitoring.current ? 1 : 0;
      call.monitor = gain;
      input.connect(recorder, 0, 0);
      input.connect(enhancer);
      enhancer.connect(recorder, 0, 1);
      enhancer.connect(gain).connect(context.destination);
      recorder.connect(context.destination);
      call.fileSource?.start();
      setPhase("running");
    } catch (cause) {
      end(
        call,
        cause instanceof Error
          ? cause.message
          : "ストリーミングを開始できませんでした。",
      );
    }
  }

  return {
    phase,
    start,
    stop,
    monitor,
    monitorEnabled,
    elapsed,
    waveforms,
    result,
    error,
    warning,
  };
}
