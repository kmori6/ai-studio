import { checkResponse } from "../../lib/api";
import { pcmAudio } from "../../lib/audio-output";
import { sse } from "../../lib/sse";

const endpoint = "/api/tts/cloud";

export const models = [
  "gemini-3.8-flash-lite-tts",
  "gemini-3.8-flash-tts",
] as const;
export type Model = (typeof models)[number];

export const formats = {
  "audio/wav": { label: "WAV", extension: "wav" },
  "audio/l16": { label: "Linear PCM", extension: "pcm" },
  "audio/mulaw": { label: "μ-law", extension: "ulaw" },
  "audio/alaw": { label: "A-law", extension: "alaw" },
} as const;
export type Format = keyof typeof formats;
export type Rate = 8000 | 16000 | 24000;
export type Speaker = { id: number; name: string; voice: string };
export type Turn = { id: number; speaker: number; text: string; style: string };
export type Speech = {
  model: Model;
  speakers: { name: string; voice: string }[];
  turns: Omit<Turn, "id">[];
  mime: Format;
  rate: Rate;
  stream: boolean;
};
export type SpeechResult = { preview: File; download: File };

export function audioBytes(encoded: string) {
  const text = atob(encoded);
  return Uint8Array.from(text, (char) => char.charCodeAt(0)).buffer;
}

export function audioBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result.slice(reader.result.indexOf(",") + 1));
      } else {
        reject(new Error("音声ファイルを読み込めませんでした。"));
      }
    };
    reader.onerror = () =>
      reject(new Error("音声ファイルを読み込めませんでした。"));
    reader.readAsDataURL(file);
  });
}

function toPcm(data: ArrayBuffer, mime: Format) {
  if (mime !== "audio/alaw" && mime !== "audio/mulaw") return data;
  const encoded = new Uint8Array(data);
  const linear = new DataView(new ArrayBuffer(encoded.length * 2));
  for (const [index, byte] of encoded.entries()) {
    let value: number;
    if (mime === "audio/mulaw") {
      const code = byte ^ 0xff;
      const magnitude = (((code & 15) << 3) + 132) << ((code >> 4) & 7);
      value = code & 128 ? 132 - magnitude : magnitude - 132;
    } else {
      const code = byte ^ 0x55;
      const exponent = (code >> 4) & 7;
      const fraction = (code & 15) << 4;
      const magnitude =
        exponent === 0 ? fraction + 8 : (fraction + 264) << (exponent - 1);
      value = code & 128 ? magnitude : -magnitude;
    }
    linear.setInt16(index * 2, value, true);
  }
  return linear.buffer;
}

export async function synthesizeGemini(
  speech: Speech,
  signal: AbortSignal,
  context: AudioContext | null,
  onAudio: () => void,
): Promise<SpeechResult & { remaining: number }> {
  const response = await checkResponse(
    await fetch(`${endpoint}/synthesize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(speech),
      signal,
    }),
  );
  if (speech.mime === "audio/wav" && !speech.stream) {
    const file = new File([await response.blob()], "gemini.wav", {
      type: speech.mime,
    });
    if (!file.size) throw new Error("Gemini から音声が返りませんでした。");
    return { preview: file, download: file, remaining: 0 };
  }
  // Only streaming plays through Web Audio. The same PCM frames produce the WAV preview.
  if (!context) throw new Error("このブラウザで音声を再生できませんでした。");
  const audio = pcmAudio(context, speech.stream, speech.rate, "gemini.wav");
  const chunks: ArrayBuffer[] = [];
  const append = (bytes: ArrayBuffer) => {
    chunks.push(bytes);
    audio.append(toPcm(bytes, speech.mime));
  };
  if (speech.stream) {
    if (!response.body)
      throw new Error("音声ストリームを読み込めませんでした。");
    let done = false;
    for await (const data of sse(response.body)) {
      const event: { audio?: string; error?: string; done?: boolean } =
        JSON.parse(data);
      if (event.error) throw new Error(event.error);
      if (event.audio) {
        if (!chunks.length) onAudio();
        append(audioBytes(event.audio));
      }
      if (event.done) {
        done = true;
        break;
      }
    }
    if (!done) throw new Error("音声ストリームが途中で終了しました。");
  } else {
    append(await response.arrayBuffer());
  }
  const preview = audio.finish();
  if (!preview) throw new Error("Gemini から音声が返りませんでした。");
  const download =
    speech.mime === "audio/wav"
      ? preview
      : new File(chunks, `gemini.${formats[speech.mime].extension}`, {
          type: speech.mime,
        });
  return { preview, download, remaining: audio.remaining() };
}

export type Voice = {
  id?: string;
  key?: string;
  type?: "prebuilt" | "prompted" | "replicated";
  display_name?: string;
  description?: string;
  language_code?: string | string[];
  region_code?: string | string[];
  gender?: string;
  pitch?: string;
  accent?: string;
  persona?: string | string[];
  context?: string | string[];
  expire_time?: string;
  sample_audio?: { data: string };
  prompted?: { base_voice?: string; input?: string };
};
export type VoicePage = { voices?: Voice[]; next_page_token?: string };

export async function voiceApi<T>(
  path: string,
  options?: RequestInit,
): Promise<T> {
  const response = await checkResponse(
    await fetch(`${endpoint}/voices${path}`, options),
  );
  return response.json();
}
