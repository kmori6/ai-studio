import { useCallback, useEffect, useRef, useState } from "react";
import {
  decodeFile,
  fileSampleRate,
  recordFile,
  streamFile,
  streamingRate,
} from "../../lib/audio-input";
import {
  attachMicrophone,
  captureMicrophone,
  stopTracks,
} from "../../lib/microphone";
import { realtimeSampleRate } from "../../lib/pcm-session";
import {
  openStream,
  type RuntimeState,
  releaseRuntime,
  runtimeState,
  transcribe,
  type Word,
} from "./api";
import { type CloudSettings, openCloudStream, transcribeCloud } from "./cloud";
import type { Mode, Settings } from "./settings";

type Phase =
  | "idle"
  | "loading"
  | "recording"
  | "listening"
  | "streaming"
  | "finishing";

type Result = {
  text: string;
  words: Word[];
  language?: string;
  duration?: number;
};
const emptyResult: Result = { text: "", words: [] };

export function useAsr(settings: Settings, cloud: CloudSettings | null) {
  const isCloud = cloud !== null;
  const active = useRef<AbortController | null>(null);
  const stopCapture = useRef<(() => void) | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result>(emptyResult);
  const [partial, setPartial] = useState("");
  const [completed, setCompleted] = useState(false);
  const [runtime, setRuntime] = useState<RuntimeState | null>(null);
  const [releasing, setReleasing] = useState(false);

  const readRuntime = useCallback(
    async (signal?: AbortSignal) => {
      if (isCloud) return;
      try {
        const status = await runtimeState(signal);
        if (!signal?.aborted) setRuntime(status);
      } catch {
        if (!signal?.aborted) setRuntime(null);
      }
    },
    [isCloud],
  );

  useEffect(() => {
    const controller = new AbortController();
    void readRuntime(controller.signal);
    const timer = window.setInterval(
      () => void readRuntime(controller.signal),
      2500,
    );
    return () => {
      window.clearInterval(timer);
      controller.abort();
      active.current?.abort();
      active.current = null;
    };
  }, [readRuntime]);

  function run(operation: (signal: AbortSignal) => Promise<void>) {
    if (active.current || releasing) return;
    const controller = new AbortController();
    active.current = controller;
    setError("");
    setPhase("loading");
    void operation(controller.signal)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            cause instanceof Error
              ? cause.message
              : "処理に失敗しました。もう一度お試しください。",
          );
        }
      })
      .finally(() => {
        if (active.current !== controller) return;
        active.current = null;
        stopCapture.current = null;
        setPhase("idle");
        void readRuntime();
      });
  }

  function startResult() {
    const phrases = (isCloud ? "" : settings.phrases)
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    if (phrases.length > 30 || phrases.some((phrase) => phrase.length > 120)) {
      throw new Error("単語ブーストは30行まで、1行120文字以内にしてください。");
    }
    setResult(emptyResult);
    setPartial("");
    setCompleted(false);
    setProgress(0);
  }

  function connect(sampleRate: number, signal: AbortSignal) {
    if (cloud) {
      return openCloudStream(
        cloud,
        signal,
        (delta) => setPartial((previous) => previous + delta),
        (text) => setResult({ text, words: [] }),
      );
    }
    return openStream(settings, sampleRate, signal, (event) => {
      if (signal.aborted) return;
      if (event.type === "partial") {
        setPartial((previous) => previous + event.delta);
      } else {
        setPartial("");
        setResult((previous) => ({
          text: [previous.text, event.text].filter(Boolean).join("\n"),
          words: [...previous.words, ...event.words],
          language:
            settings.language === "auto" ? undefined : settings.language,
        }));
      }
    });
  }

  function selectFile(next: File | null) {
    setError("");
    if (next && next.size > 50 * 1024 * 1024) {
      setError("音声ファイルは 50 MB 以下にしてください。");
      return;
    }
    setFile(next);
  }

  function runFile(mode: Mode) {
    if (!file) return;
    run(async (signal) => {
      startResult();
      if (mode === "offline") {
        const transcript = cloud
          ? await transcribeCloud(file, cloud, signal)
          : await transcribe(file, settings, signal);
        setResult({ ...transcript, words: transcript.words ?? [] });
      } else {
        const sampleRate = cloud ? realtimeSampleRate : fileSampleRate;
        const audio = await decodeFile(file, sampleRate);
        const stream = await connect(sampleRate, signal);
        try {
          setPhase("streaming");
          const send = streamFile(audio, stream.send, setProgress, signal).then(
            () => {
              setPhase("finishing");
              stream.commit();
            },
          );
          await Promise.all([send, stream.finished]);
        } finally {
          stream.close();
        }
      }
      setPartial("");
      setCompleted(true);
    });
  }

  function startMicrophone(mode: Mode) {
    run(async (signal) => {
      if (mode === "offline") {
        const recording = await recordFile(signal, (stop) => {
          stopCapture.current = stop;
          setPhase("recording");
        });
        selectFile(recording);
        return;
      }
      startResult();
      const context = new AudioContext(
        cloud ? { sampleRate: realtimeSampleRate } : undefined,
      );
      let media: MediaStream | undefined;
      try {
        const resumed = context.resume();
        void resumed.catch(() => {});
        media = await captureMicrophone();
        await resumed;
        const stream = await connect(streamingRate(context), signal);
        try {
          const captureError = Promise.withResolvers<void>();
          const flush = await attachMicrophone(
            context,
            media,
            (chunk) => {
              if (signal.aborted) return;
              try {
                stream.send(chunk);
              } catch (cause) {
                captureError.reject(cause);
              }
            },
            stream.commit,
          );
          stopCapture.current = () => {
            setPhase("finishing");
            flush();
            stopTracks(media);
          };
          setPhase("listening");
          await Promise.race([stream.finished, captureError.promise]);
          setPartial("");
          setCompleted(true);
        } finally {
          stream.close();
        }
      } finally {
        stopTracks(media);
        await context.close();
      }
    });
  }

  async function release() {
    setReleasing(true);
    setError("");
    try {
      await releaseRuntime();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "GPU を解放できませんでした。",
      );
    } finally {
      await readRuntime();
      setReleasing(false);
    }
  }

  return {
    phase,
    file,
    selectFile,
    progress,
    error,
    result,
    partial,
    completed,
    runtime,
    releasing,
    clearResult: () => {
      setError("");
      setResult(emptyResult);
      setPartial("");
      setCompleted(false);
    },
    runFile,
    startMicrophone,
    stop: () => stopCapture.current?.(),
    release,
    cancel: () => {
      active.current?.abort();
      setPartial("");
    },
  };
}
