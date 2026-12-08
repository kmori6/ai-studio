import { captureMicrophone, stopTracks } from "./microphone";

export function streamingRate(context: AudioContext) {
  if (context.sampleRate < 8000 || context.sampleRate > 96000) {
    throw new Error(
      "マイクのサンプリング周波数を 8〜96 kHz に設定してください。",
    );
  }
  return context.sampleRate;
}

export async function recordFile(
  signal: AbortSignal,
  active: (stop: () => void) => void,
  { raw = false }: { raw?: boolean } = {},
): Promise<File> {
  if (typeof MediaRecorder === "undefined")
    throw new Error("このブラウザは録音に対応していません。");
  const media = await captureMicrophone(undefined, raw);
  try {
    signal.throwIfAborted();
    const recorder = new MediaRecorder(media);
    const chunks: Blob[] = [];
    const result = Promise.withResolvers<File>();
    const stop = () => {
      if (recorder.state !== "inactive") recorder.stop();
    };
    recorder.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    recorder.onerror = () => result.reject(new Error("録音できませんでした。"));
    recorder.onstop = () => {
      if (signal.aborted) {
        result.reject(signal.reason);
        return;
      }
      const extension = recorder.mimeType.includes("mp4")
        ? "m4a"
        : recorder.mimeType.includes("ogg")
          ? "ogg"
          : "webm";
      result.resolve(
        new File(chunks, `録音.${extension}`, { type: recorder.mimeType }),
      );
    };
    recorder.start();
    active(stop);
    signal.addEventListener("abort", stop, { once: true });
    try {
      return await result.promise;
    } finally {
      signal.removeEventListener("abort", stop);
    }
  } finally {
    stopTracks(media);
  }
}

export const fileSampleRate = 16000;

export async function decodeFile(file: File, sampleRate = fileSampleRate) {
  try {
    const context = new OfflineAudioContext(1, 1, sampleRate);
    const audio = await context.decodeAudioData(await file.arrayBuffer());
    if (audio.length < 320) throw new Error("empty audio");
    return audio;
  } catch {
    throw new Error(
      "このブラウザで音声を読み込めませんでした。WAV または MP3 でお試しください。",
    );
  }
}

export async function streamFile(
  audio: AudioBuffer,
  send: (chunk: ArrayBuffer) => void,
  progress: (fraction: number) => void,
  signal: AbortSignal,
) {
  const channels = Array.from(
    { length: audio.numberOfChannels },
    (_, channel) => audio.getChannelData(channel),
  );
  const frameSize = Math.round(audio.sampleRate * 0.08);
  for (let start = 0; start < audio.length; start += frameSize) {
    signal.throwIfAborted();
    const end = Math.min(start + frameSize, audio.length);
    const frame = new ArrayBuffer((end - start) * 2);
    const view = new DataView(frame);
    writePcm(view, channels, start, end, 0);
    send(frame);
    progress(end / audio.length);
    if (end < audio.length)
      await new Promise((resolve) => window.setTimeout(resolve, 80));
  }
}

function writePcm(
  view: DataView,
  channels: Float32Array[],
  start: number,
  end: number,
  offset: number,
  gain = 1,
) {
  for (let index = start; index < end; index++) {
    let sample = 0;
    for (const channel of channels) sample += channel[index];
    sample = (sample / channels.length) * gain;
    view.setInt16(
      offset + (index - start) * 2,
      Math.max(-1, Math.min(1, sample)) * 32767,
      true,
    );
  }
}

export async function wavFile(file: File, signal: AbortSignal) {
  const audio = await decodeFile(file);
  signal.throwIfAborted();
  if (audio.duration > 300)
    throw new Error("一括処理の音声は 5 分以内にしてください。");
  return encodeMonoWav(audio, "audio.wav");
}

export function encodeMonoWav(audio: AudioBuffer, name: string, gain = 1) {
  const headerSize = 44;
  const sampleSize = audio.length * 2;
  const bytes = new ArrayBuffer(headerSize + sampleSize);
  const view = new DataView(bytes);
  view.setUint32(0, 0x52494646); // RIFF
  view.setUint32(4, bytes.byteLength - 8, true);
  view.setUint32(8, 0x57415645); // WAVE
  view.setUint32(12, 0x666d7420); // fmt
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, audio.sampleRate, true);
  view.setUint32(28, audio.sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  view.setUint32(36, 0x64617461); // data
  view.setUint32(40, sampleSize, true);

  const channels = Array.from(
    { length: audio.numberOfChannels },
    (_, channel) => audio.getChannelData(channel),
  );
  writePcm(view, channels, 0, audio.length, headerSize, gain);
  return new File([bytes], name, { type: "audio/wav" });
}
