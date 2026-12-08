import { checkResponse, type RuntimeState } from "../../lib/api";
import { wavFile } from "../../lib/audio-input";
import type { Settings } from "./settings";

export type Word = {
  word: string;
  start: number;
  end: number;
  confidence?: number;
};
export type Transcript = {
  text: string;
  words?: Word[];
  language?: string;
  duration?: number;
};
export type { RuntimeState };

const base = "/api/asr";

function speechContexts(settings: Settings) {
  const phrases = [
    ...new Set(
      settings.phrases
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
    ),
  ];
  return phrases.length ? [{ phrases, boost: settings.boost }] : [];
}

export async function transcribe(
  file: File,
  settings: Settings,
  signal: AbortSignal,
): Promise<Transcript> {
  const body = new FormData();
  body.set("file", await wavFile(file, signal));
  body.set("language", settings.language);
  body.set("automatic_punctuation", String(settings.punctuation));
  body.set(
    "response_format",
    settings.timestamps || settings.language === "auto"
      ? "verbose_json"
      : "json",
  );
  body.set("speech_contexts", JSON.stringify(speechContexts(settings)));
  const response = await checkResponse(
    await fetch(`${base}/transcribe`, { method: "POST", body, signal }),
  );
  const transcript = (await response.json()) as Transcript;
  if (!settings.timestamps) delete transcript.words;
  return transcript;
}

export async function runtimeState(
  signal?: AbortSignal,
): Promise<RuntimeState> {
  const response = await checkResponse(
    await fetch(`${base}/runtime`, { signal }),
  );
  return response.json();
}

export async function releaseRuntime() {
  await checkResponse(await fetch(`${base}/runtime`, { method: "DELETE" }));
}

type NativeEvent =
  | {
      type:
        | "session.created"
        | "session.updated"
        | "input_audio_buffer.committed";
    }
  | { type: "conversation.item.input_audio_transcription.delta"; delta: string }
  | {
      type: "conversation.item.input_audio_transcription.completed";
      transcript: string;
      words?: Word[];
    }
  | { type: "error"; message?: string; error?: { message?: string } };

type TranscriptEvent =
  | { type: "partial"; delta: string }
  | { type: "final"; text: string; words: Word[] };

export async function openStream(
  settings: Settings,
  sampleRate: number,
  signal: AbortSignal,
  onText: (event: TranscriptEvent) => void,
) {
  signal.throwIfAborted();
  const address = new URL(`${base}/stream`, window.location.href);
  address.protocol = address.protocol === "https:" ? "wss:" : "ws:";
  address.searchParams.set("right_context", String(settings.right_context));
  address.searchParams.set("endpointing", String(settings.endpointing));
  const socket = new WebSocket(address);
  const ready = Promise.withResolvers<void>();
  const finished = Promise.withResolvers<void>();
  void finished.promise.catch(() => {});
  const stop = () => {
    socket.close();
    ready.reject(signal.reason);
    finished.reject(signal.reason);
  };
  const fail = (message: string) => {
    const error = new Error(message);
    ready.reject(error);
    finished.reject(error);
  };
  signal.addEventListener("abort", stop, { once: true });
  socket.onerror = () =>
    fail(
      "ストリーミングに接続できませんでした。API の起動を確認してください。",
    );
  socket.onclose = () => {
    signal.removeEventListener("abort", stop);
    fail("音声の接続が途切れました。");
  };
  socket.onmessage = ({ data }) => {
    const event = JSON.parse(data) as NativeEvent;
    switch (event.type) {
      case "session.created":
        socket.send(
          JSON.stringify({
            type: "session.update",
            session: {
              sample_rate: sampleRate,
              language: settings.language,
              automatic_punctuation: settings.punctuation,
              word_timestamps: settings.timestamps,
              endpointing_ms: settings.silence_ms,
              speech_contexts: speechContexts(settings),
            },
          }),
        );
        break;
      case "session.updated":
        ready.resolve();
        break;
      case "error":
        fail(
          event.message ??
            event.error?.message ??
            "ストリーミング認識に失敗しました。",
        );
        break;
      case "input_audio_buffer.committed":
        finished.resolve();
        break;
      case "conversation.item.input_audio_transcription.delta":
        onText({ type: "partial", delta: event.delta });
        break;
      case "conversation.item.input_audio_transcription.completed":
        onText({
          type: "final",
          text: event.transcript,
          words: event.words ?? [],
        });
        break;
    }
  };
  try {
    await ready.promise;
  } catch (error) {
    socket.close();
    throw error;
  }
  return {
    send: (data: ArrayBuffer) => {
      if (
        socket.readyState !== WebSocket.OPEN ||
        socket.bufferedAmount > 512_000
      ) {
        throw new Error(
          "音声を送信できませんでした。接続を確認して再実行してください。",
        );
      }
      socket.send(data);
    },
    commit: () =>
      socket.send(JSON.stringify({ type: "input_audio_buffer.commit" })),
    finished: finished.promise,
    close: () => socket.close(),
  };
}
