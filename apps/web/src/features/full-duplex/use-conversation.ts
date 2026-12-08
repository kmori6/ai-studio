import { useEffect, useRef, useState } from "react";
import { connectOpenai, type VoiceCall } from "./connection";
import { connectHaru } from "./haru";
import type { VoiceEvent } from "./voice-transport";

export type Mode = "openai" | "haru";
type Phase = "idle" | "connecting" | "active" | "stopping" | "ended";
const emptyTranscript = { user: "", model: "" };

export function useConversation() {
  const call = useRef<VoiceCall | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  const [transcript, setTranscript] = useState(emptyTranscript);

  useEffect(
    () => () => {
      const active = call.current;
      call.current = null;
      void active?.close();
    },
    [],
  );

  function reset() {
    setPhase("idle");
    setError("");
    setMuted(false);
    setPlaybackBlocked(false);
    setTranscript(emptyTranscript);
  }

  function start(
    mode: Mode,
    settings: {
      reference: File | null;
      instructions: string;
      speakFirst: boolean;
      voice: string;
    },
  ) {
    if (call.current) return;
    reset();
    setPhase("connecting");
    const player = new Audio();
    audio.current = player;
    function onEvent(event: VoiceEvent) {
      if (call.current !== active) return;
      switch (event.type) {
        case "ready":
          setPhase("active");
          break;
        case "transcript":
          setTranscript((current) => ({
            ...current,
            [event.speaker]: current[event.speaker] + event.text,
          }));
          break;
        case "ended":
        case "error":
          call.current = null;
          setPhase(event.type === "ended" ? "ended" : "idle");
          setPlaybackBlocked(false);
          if (event.type === "error") setError(event.message);
          break;
      }
    }
    const active =
      mode === "haru"
        ? connectHaru(settings, onEvent)
        : connectOpenai({
            audio: player,
            instructions: settings.instructions,
            voice: settings.voice,
            onEvent,
            onPlaybackBlocked() {
              if (call.current === active) setPlaybackBlocked(true);
            },
          });
    call.current = active;
  }

  async function stop() {
    const active = call.current;
    if (!active) return;
    setPhase("stopping");
    const confirmed = await active.close();
    if (call.current !== active) return;
    call.current = null;
    setPhase("ended");
    setPlaybackBlocked(false);
    if (!confirmed)
      setError(
        "音声接続を閉じましたが、OpenAI から終了の確認を受け取れませんでした。",
      );
  }

  function toggleMute() {
    call.current?.mute(!muted);
    setMuted(!muted);
  }

  async function play() {
    if (!audio.current) return;
    try {
      await audio.current.play();
      setPlaybackBlocked(false);
    } catch {
      setError(
        "音声を再生できませんでした。ブラウザの音声再生設定を確認してください。",
      );
    }
  }

  return {
    phase,
    error,
    muted,
    playbackBlocked,
    transcript,
    start,
    stop,
    toggleMute,
    play,
    reset,
  };
}
