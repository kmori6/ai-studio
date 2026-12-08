import { useEffect, useRef, useState } from "react";

const minimumSeconds = 3;
const maximumSeconds = 180;

type Recording = {
  stream?: MediaStream;
  recorder?: MediaRecorder;
  interval?: ReturnType<typeof setInterval>;
  limit?: ReturnType<typeof setTimeout>;
};

type Phase = "idle" | "requesting" | "recording" | "finishing";

function release(recording: Recording) {
  clearInterval(recording.interval);
  clearTimeout(recording.limit);
  for (const track of recording.stream?.getTracks() ?? []) track.stop();
}

export function useReferenceRecording(onRecorded: (file: File) => void) {
  const active = useRef<Recording | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");

  useEffect(
    () => () => {
      const recording = active.current;
      active.current = null;
      if (recording) release(recording);
    },
    [],
  );

  function cancel() {
    const recording = active.current;
    active.current = null;
    if (recording) release(recording);
    setPhase("idle");
  }

  function stop() {
    const recorder = active.current?.recorder;
    if (recorder?.state !== "recording") return;
    setPhase("finishing");
    recorder.stop();
  }

  async function start() {
    if (active.current) return;
    setError("");
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError(
        "このブラウザでは録音できません。localhost または HTTPS で開くか、音声ファイルを選んでください。",
      );
      return;
    }

    const recording: Recording = {};
    active.current = recording;
    setPhase("requesting");
    setElapsed(0);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1 },
      });
      recording.stream = stream;
      if (active.current !== recording) {
        release(recording);
        return;
      }

      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recording.recorder = recorder;
      recorder.ondataavailable = ({ data }) => {
        if (data.size > 0) chunks.push(data);
      };
      recorder.onerror = () => {
        if (active.current !== recording) return;
        cancel();
        setError(
          "録音できませんでした。マイクを確認して、もう一度お試しください。",
        );
      };
      recorder.onstop = () => {
        if (active.current !== recording) return;
        const seconds = (performance.now() - startedAt) / 1000;
        cancel();
        if (seconds < minimumSeconds) {
          setError(
            "録音が短すぎます。3 秒以上話してから録音を終了してください。",
          );
        } else if (chunks.length === 0) {
          setError(
            "音声を録音できませんでした。マイクを確認して、もう一度お試しください。",
          );
        } else {
          onRecorded(
            new File(chunks, "録音した参照音声", { type: recorder.mimeType }),
          );
        }
      };
      const startedAt = performance.now();
      recorder.start();
      setPhase("recording");
      recording.interval = setInterval(() => {
        setElapsed(Math.floor((performance.now() - startedAt) / 1000));
      }, 250);
      recording.limit = setTimeout(stop, maximumSeconds * 1000);
    } catch (cause) {
      if (active.current !== recording) return;
      cancel();
      if (cause instanceof DOMException && cause.name === "NotAllowedError") {
        setError(
          "ブラウザでマイクの使用を許可してから、もう一度お試しください。",
        );
      } else if (
        cause instanceof DOMException &&
        cause.name === "NotFoundError"
      ) {
        setError(
          "マイクが見つかりません。マイクを接続して、もう一度お試しください。",
        );
      } else {
        setError(
          "録音を開始できませんでした。マイクを確認して、もう一度お試しください。",
        );
      }
    }
  }

  return {
    phase,
    elapsed,
    error,
    start,
    stop,
    cancel,
    clearError: () => setError(""),
  };
}
