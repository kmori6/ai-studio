import { useCallback, useEffect, useRef, useState } from "react";
import {
  encodeMonoWav,
  fileSampleRate,
  recordFile,
  streamFile,
} from "../../lib/audio-input";
import { pcmAudio } from "../../lib/audio-output";
import {
  attachMicrophone,
  captureMicrophone,
  stopTracks,
} from "../../lib/microphone";
import { openPcmSession } from "../../lib/pcm-session";
import {
  type AudioRole,
  convertFile,
  duration,
  outputFileName,
  type Preset,
  readAudio,
} from "./api";

type Phase = "preparing" | "recording" | "converting" | "live" | "finishing";

export function useConversion() {
  const active = useRef<AbortController | null>(null);
  const stopCapture = useRef<(() => void) | null>(null);
  const playback = useRef<AudioContext | null>(null);
  const [phase, setPhase] = useState<Phase | null>(null);
  const [recording, setRecording] = useState<AudioRole | null>(null);
  const [output, setOutput] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(0);

  const closePlayback = useCallback(() => {
    const context = playback.current;
    playback.current = null;
    if (context) void context.close().catch(() => {});
  }, []);

  useEffect(
    () => () => {
      active.current?.abort();
      closePlayback();
    },
    [closePlayback],
  );

  async function run(operation: (signal: AbortSignal) => Promise<void>) {
    if (active.current) return;
    const request = new AbortController();
    const signal = request.signal;
    active.current = request;
    setPhase("preparing");
    setError("");
    setOutput(null);
    setProgress(0);
    closePlayback();
    try {
      await operation(signal);
    } catch (cause) {
      if (!signal.aborted) {
        closePlayback();
        setError(
          cause instanceof Error
            ? cause.message
            : "音声を変換できませんでした。",
        );
      }
    } finally {
      if (signal.aborted) closePlayback();
      request.abort();
      active.current = null;
      stopCapture.current = null;
      setRecording(null);
      setPhase(null);
    }
  }

  async function record(role: AudioRole, onFile: (file: File) => void) {
    await run(async (signal) => {
      let timer: number | undefined;
      try {
        const audio = await recordFile(signal, (stop) => {
          stopCapture.current = stop;
          setRecording(role);
          setPhase("recording");
          timer = window.setTimeout(stop, duration[role] * 1000 - 250);
        });
        if (!signal.aborted) onFile(audio);
      } finally {
        window.clearTimeout(timer);
      }
    });
  }

  async function convert(source: File, reference: File, preset: Preset) {
    await run(async (signal) => {
      const [input, target] = await Promise.all([
        readAudio(source, "source"),
        readAudio(reference, "reference"),
      ]);
      signal.throwIfAborted();
      setPhase("converting");
      const result = await convertFile(input, target, preset, signal);
      signal.throwIfAborted();
      setOutput(result);
    });
  }

  async function stream(
    source: File | null,
    reference: File,
    preset: Preset,
    audible: boolean,
  ) {
    await run(async (signal) => {
      const context = new AudioContext({ sampleRate: fileSampleRate });
      playback.current = context;
      const resumed = context.resume();
      void resumed.catch(() => {});
      let media: MediaStream | undefined;
      let timer: number | undefined;
      try {
        const [input, target] = await Promise.all([
          source ? readAudio(source, "source") : null,
          readAudio(reference, "reference"),
        ]);
        if (!input) media = await captureMicrophone();
        await resumed;
        const referenceWav = await encodeMonoWav(
          target,
          "reference.wav",
        ).arrayBuffer();
        signal.throwIfAborted();
        const audio = pcmAudio(
          context,
          audible,
          fileSampleRate,
          outputFileName,
        );
        const session = await openPcmSession(
          `/api/voice-conversion/stream?preset=${preset}`,
          referenceWav,
          signal,
          () => {},
          undefined,
          audio.append,
          { waitForConfiguration: true, service: "MeanVC2", timeout: 90_000 },
        );
        try {
          function finish() {
            setPhase("finishing");
            session.commit();
          }

          if (input) {
            setPhase("converting");
            await Promise.all([
              streamFile(input, session.send, setProgress, signal).then(finish),
              session.finished,
            ]);
          } else if (media) {
            const microphone = media;
            signal.throwIfAborted();
            const fault = Promise.withResolvers<never>();
            void fault.promise.catch(() => {});
            const flush = await attachMicrophone(
              context,
              microphone,
              (chunk) => {
                if (signal.aborted) return;
                try {
                  session.send(chunk);
                } catch (cause) {
                  fault.reject(cause);
                }
              },
              finish,
            );
            signal.throwIfAborted();
            stopCapture.current = () => {
              stopCapture.current = null;
              setPhase("finishing");
              flush();
              stopTracks(microphone);
            };
            for (const track of microphone.getAudioTracks()) {
              track.addEventListener("ended", () =>
                fault.reject(new Error("マイクの接続が切れました。")),
              );
            }
            timer = window.setTimeout(
              () => stopCapture.current?.(),
              duration.source * 1000 - 250,
            );
            setPhase("live");
            await Promise.race([session.finished, fault.promise]);
          }
          signal.throwIfAborted();
          const result = audio.finish();
          setOutput(result);
          window.setTimeout(
            () => {
              if (playback.current === context) closePlayback();
            },
            audio.remaining() * 1000 + 150,
          );
        } finally {
          session.close();
        }
      } finally {
        window.clearTimeout(timer);
        stopTracks(media);
      }
    });
  }

  return {
    phase,
    recording,
    output,
    error,
    progress,
    convert,
    stream,
    record,
    clearOutput: () => setOutput(null),
    cancel: () => active.current?.abort(),
    stop: () => stopCapture.current?.(),
  };
}
