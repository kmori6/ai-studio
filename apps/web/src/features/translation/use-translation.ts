import { useEffect, useRef, useState } from "react";
import { checkResponse } from "../../lib/api";
import {
  decodeFile,
  recordFile,
  streamFile,
  wavFile,
} from "../../lib/audio-input";
import { pcmAudio } from "../../lib/audio-output";
import {
  attachMicrophone,
  captureMicrophone,
  stopTracks,
} from "../../lib/microphone";
import { openPcmSession, realtimeSampleRate } from "../../lib/pcm-session";

type Phase =
  | "idle"
  | "connecting"
  | "listening"
  | "streaming"
  | "finishing"
  | "recording"
  | "translating";

export function useTranslation() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [text, setText] = useState("");
  const [transcript, setTranscript] = useState("");
  const [output, setOutput] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(0);
  const [completed, setCompleted] = useState(false);
  const active = useRef<AbortController | null>(null);
  const playback = useRef<AudioContext | null>(null);
  const stopCapture = useRef<(() => void) | null>(null);

  useEffect(
    () => () => {
      active.current?.abort();
      active.current = null;
      if (playback.current) {
        void playback.current.close();
        playback.current = null;
      }
    },
    [],
  );

  function clear() {
    setError("");
    setText("");
    setTranscript("");
    setOutput(null);
    setCompleted(false);
    setProgress(0);
    const previous = playback.current;
    playback.current = null;
    if (previous) void previous.close();
  }

  function begin(phase: Phase) {
    if (active.current) return null;
    clear();
    setPhase(phase);
    const controller = new AbortController();
    active.current = controller;
    return controller;
  }

  function end(controller: AbortController) {
    if (active.current !== controller) return;
    active.current = null;
    stopCapture.current = null;
    setPhase("idle");
  }

  function report(cause: unknown, signal: AbortSignal) {
    if (!signal.aborted) {
      setError(cause instanceof Error ? cause.message : "翻訳に失敗しました。");
    }
  }

  async function start(file: File | null, language: string, audible: boolean) {
    const controller = begin("connecting");
    if (!controller) return;
    const { signal } = controller;
    let context: AudioContext | undefined;
    let media: MediaStream | undefined;
    let remaining = 0;

    try {
      context = new AudioContext({ sampleRate: realtimeSampleRate });
      playback.current = context;
      const resumed = context.resume();
      void resumed.catch(() => {});
      const audio = file ? await decodeFile(file, realtimeSampleRate) : null;
      if (audio && audio.duration > 300) {
        throw new Error("ストリーミングするファイルは5分以内にしてください。");
      }
      if (!file) media = await captureMicrophone();
      await resumed;
      signal.throwIfAborted();
      const translated = pcmAudio(
        context,
        audible,
        realtimeSampleRate,
        "translation.wav",
      );
      const stream = await openPcmSession(
        "/api/translation/cloud/stream",
        language,
        signal,
        (delta) => setText((current) => current + delta),
        undefined,
        translated.append,
      );
      try {
        const finish = () => {
          setPhase("finishing");
          stream.commit();
        };
        if (audio) {
          setPhase("streaming");
          const send = streamFile(audio, stream.send, setProgress, signal).then(
            finish,
          );
          await Promise.all([send, stream.finished]);
        } else if (media) {
          const captureError = Promise.withResolvers<void>();
          void captureError.promise.catch(() => {});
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
            finish,
          );
          stopCapture.current = () => {
            setPhase("finishing");
            flush();
            stopTracks(media);
          };
          setPhase("listening");
          await Promise.race([stream.finished, captureError.promise]);
        }
        signal.throwIfAborted();
        remaining = translated.remaining();
        setOutput(translated.finish());
        setCompleted(true);
      } finally {
        stream.close();
      }
    } catch (cause) {
      report(cause, signal);
    } finally {
      controller.abort();
      stopTracks(media);
      if (context && remaining > 0) {
        const outputContext = context;
        window.setTimeout(
          () => {
            if (playback.current !== outputContext) return;
            playback.current = null;
            void outputContext.close();
          },
          remaining * 1000 + 150,
        );
      } else if (context && playback.current === context) {
        playback.current = null;
        void context.close();
      }
      end(controller);
    }
  }

  async function record(onFile: (file: File) => void) {
    const controller = begin("connecting");
    if (!controller) return;
    const { signal } = controller;
    try {
      const audio = await recordFile(signal, (stop) => {
        stopCapture.current = stop;
        setPhase("recording");
      });
      if (!signal.aborted) onFile(audio);
    } catch (cause) {
      report(cause, signal);
    } finally {
      end(controller);
    }
  }

  async function translateFile(file: File, source: string) {
    const controller = begin("translating");
    if (!controller) return;
    const { signal } = controller;
    try {
      const body = new FormData();
      body.set("file", await wavFile(file, signal));
      body.set("source", source);
      const response = await checkResponse(
        await fetch("/api/translation/local/translate", {
          method: "POST",
          body,
          signal,
        }),
      );
      const result = (await response.json()) as {
        transcript: string;
        translation: string;
      };
      if (signal.aborted) return;
      setText(result.translation);
      setTranscript(result.transcript);
      setCompleted(true);
    } catch (cause) {
      report(cause, signal);
    } finally {
      end(controller);
    }
  }

  return {
    phase,
    progress,
    error,
    text,
    transcript,
    output,
    completed,
    start,
    record,
    translateFile,
    clear,
    stop: () => stopCapture.current?.(),
    cancel: () => active.current?.abort(),
  };
}
