import microphoneProcessor from "./microphone.worklet.js?url&no-inline";

export async function captureMicrophone(deviceId?: string, raw = false) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error(
      "マイクを使うには localhost または HTTPS で開いてください。",
    );
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        deviceId: deviceId ? { exact: deviceId } : undefined,
        ...(raw && {
          autoGainControl: false,
          echoCancellation: false,
          noiseSuppression: false,
        }),
      },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "NotAllowedError") {
      throw new Error("ブラウザのマイク権限を許可してから再実行してください。");
    }
    throw new Error(
      "マイクを開けませんでした。接続とブラウザ設定を確認してください。",
    );
  }
}

export async function attachMicrophone(
  context: AudioContext,
  media: MediaStream,
  onAudio: (data: ArrayBuffer) => void,
  onEnd?: () => void,
  stereo?: { secondary?: MediaStream },
) {
  await context.audioWorklet.addModule(microphoneProcessor);
  const source = context.createMediaStreamSource(media);
  const worklet = new AudioWorkletNode(context, "studio-microphone", {
    channelCount: stereo ? 2 : 1,
    channelCountMode: "explicit",
    channelInterpretation: stereo ? "discrete" : "speakers",
    processorOptions: { channels: stereo ? 2 : 1 },
  });
  const muted = context.createGain();
  muted.gain.value = 0;
  worklet.port.onmessage = ({ data }) => {
    if (data === "finished") onEnd?.();
    else onAudio(data);
  };
  if (stereo) {
    const merger = context.createChannelMerger(2);
    source.connect(merger, 0, 0);
    if (stereo.secondary) {
      context.createMediaStreamSource(stereo.secondary).connect(merger, 0, 1);
    }
    merger.connect(worklet);
  } else {
    source.connect(worklet);
  }
  worklet.connect(muted).connect(context.destination);
  return () => worklet.port.postMessage("flush");
}

export function stopTracks(media?: MediaStream) {
  for (const track of media?.getTracks() ?? []) track.stop();
}
