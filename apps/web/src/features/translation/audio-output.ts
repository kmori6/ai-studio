import { realtimeSampleRate } from "../../lib/pcm-session";

export function translatedAudio(context: AudioContext, audible: boolean) {
  const chunks: ArrayBuffer[] = [];
  let next = 0;
  let size = 0;

  return {
    append(pcm: ArrayBuffer) {
      if (!pcm.byteLength || pcm.byteLength % 2) return;
      chunks.push(pcm);
      size += pcm.byteLength;
      if (!audible) return;
      const view = new DataView(pcm);
      const buffer = context.createBuffer(
        1,
        pcm.byteLength / 2,
        realtimeSampleRate,
      );
      const channel = buffer.getChannelData(0);
      for (let index = 0; index < channel.length; index++) {
        channel[index] = view.getInt16(index * 2, true) / 32768;
      }
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      next = Math.max(next, context.currentTime + 0.04);
      source.start(next);
      next += buffer.duration;
    },
    finish() {
      if (!size) return null;
      const header = new DataView(new ArrayBuffer(44));
      header.setUint32(0, 0x52494646); // RIFF
      header.setUint32(4, 36 + size, true);
      header.setUint32(8, 0x57415645); // WAVE
      header.setUint32(12, 0x666d7420); // fmt
      header.setUint32(16, 16, true);
      header.setUint16(20, 1, true);
      header.setUint16(22, 1, true);
      header.setUint32(24, realtimeSampleRate, true);
      header.setUint32(28, realtimeSampleRate * 2, true);
      header.setUint16(32, 2, true);
      header.setUint16(34, 16, true);
      header.setUint32(36, 0x64617461); // data
      header.setUint32(40, size, true);
      return new File([header.buffer, ...chunks], "translation.wav", {
        type: "audio/wav",
      });
    },
    remaining() {
      return Math.max(0, next - context.currentTime);
    },
  };
}
