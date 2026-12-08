import { useEffect, useRef, useState } from "react";
import {
  attachMicrophone,
  captureMicrophone,
  stopTracks,
} from "../../lib/microphone";
import { openPcmSession, realtimeSampleRate } from "../../lib/pcm-session";

export function useAgentDictation(
  open: boolean,
  onText: (text: string) => void,
  onError: (message: string) => void,
) {
  const [state, setState] = useState<
    "idle" | "connecting" | "recording" | "finishing"
  >("idle");
  const active = useRef<AbortController | null>(null);
  const stopRecording = useRef<(() => void) | null>(null);

  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (!open) active.current?.abort();
  }, [open]);

  async function start(prefix: string) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setState("connecting");
    let context: AudioContext | undefined;
    let microphone: MediaStream | undefined;
    let closeSocket: (() => void) | undefined;
    let partial = "";
    let sendError: unknown;
    const append = (text: string) => onText(prefix + text);

    try {
      context = new AudioContext({ sampleRate: realtimeSampleRate });
      await context.resume();
      const stream = await openPcmSession(
        "/api/agent/dictation",
        "{}",
        controller.signal,
        (delta) => {
          partial += delta;
          append(partial);
        },
        append,
      );
      closeSocket = stream.close;
      microphone = await captureMicrophone();
      controller.signal.throwIfAborted();
      const flush = await attachMicrophone(
        context,
        microphone,
        (pcm) => {
          try {
            stream.send(pcm);
          } catch (error) {
            sendError = error;
            controller.abort();
          }
        },
        () => stream.commit(),
      );
      controller.signal.throwIfAborted();
      stopRecording.current = () => {
        setState("finishing");
        flush();
        stopTracks(microphone);
      };
      setState("recording");
      await stream.finished;
    } catch (error) {
      if (sendError || !controller.signal.aborted) {
        const cause = sendError ?? error;
        onError(
          cause instanceof Error ? cause.message : "音声入力に失敗しました。",
        );
      }
    } finally {
      stopTracks(microphone);
      closeSocket?.();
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
    start,
    stop: () => stopRecording.current?.(),
  };
}
