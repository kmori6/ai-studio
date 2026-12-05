import type { VoiceCall } from "./connection";
import worklet from "./haru-audio-worklet.js?url&no-inline";
import type { VoiceEvent } from "./voice-transport";

const serverError =
  "Haru-4B に接続できません。Docker とモデルの保存状態を確認してください。";

export function connectHaru(
  options: {
    reference: File | null;
    instructions: string;
    speakFirst: boolean;
  },
  onEvent: (event: VoiceEvent) => void,
): VoiceCall {
  const controller = new AbortController();
  const { signal } = controller;
  let context: AudioContext | undefined;
  let microphone: MediaStream | undefined;
  let socket: WebSocket | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function close() {
    if (!signal.aborted) {
      controller.abort();
      clearTimeout(timer);
      socket?.close();
      for (const track of microphone?.getTracks() ?? []) track.stop();
      if (context && context.state !== "closed") await context.close();
    }
    return true;
  }

  function fail(message: string) {
    if (signal.aborted) return;
    void close().catch(() => {});
    onEvent({ type: "error", message });
  }

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        "マイクを使うには localhost または HTTPS から開いてください。",
      );
    }
    const audioContext = new AudioContext({
      sampleRate: 24_000,
      latencyHint: "interactive",
    });
    context = audioContext;
    const resumed = audioContext.resume();
    // The page can be stopped during setup, before the resume promise is awaited.
    void resumed.catch(() => {});
    await audioContext.audioWorklet.addModule(worklet);
    signal.throwIfAborted();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        channelCount: 1,
      },
    });
    if (signal.aborted) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    microphone = stream;
    for (const track of stream.getAudioTracks()) {
      track.addEventListener("ended", () =>
        fail("マイクが切断されました。接続し直してください。"),
      );
    }
    await resumed;
    signal.throwIfAborted();
    const audio = new AudioWorkletNode(audioContext, "haru-audio", {
      outputChannelCount: [1],
    });
    audioContext
      .createMediaStreamSource(stream)
      .connect(audio)
      .connect(audioContext.destination);

    if (options.reference && options.reference.size > 12 * 1024 * 1024) {
      throw new Error("参照音声は 12 MB 以下のファイルを選んでください。");
    }
    const url = new URL("/api/full-duplex/pcm", location.href);
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const connection = new WebSocket(url);
    socket = connection;
    connection.binaryType = "arraybuffer";
    let ready = false;
    audio.port.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
      if (
        ready &&
        connection.readyState === WebSocket.OPEN &&
        connection.bufferedAmount < 38_400
      )
        connection.send(data);
    };
    connection.onmessage = ({ data }: MessageEvent<string | ArrayBuffer>) => {
      if (signal.aborted) return;
      if (data instanceof ArrayBuffer) {
        audio.port.postMessage(data, [data]);
        return;
      }
      const message = JSON.parse(data) as {
        type: string;
        text?: string;
        message?: string;
      };
      if (message.type === "initialize") {
        clearTimeout(timer);
        timer = setTimeout(() => fail(serverError), 45_000);
        connection.send(
          JSON.stringify({
            instructions: options.instructions,
            speak_first: options.speakFirst,
            reference: options.reference !== null,
          }),
        );
        if (options.reference) connection.send(options.reference);
      } else if (message.type === "ready") {
        ready = true;
        clearTimeout(timer);
        onEvent({ type: "ready" });
      } else if (message.type === "text" && message.text) {
        onEvent({ type: "transcript", speaker: "model", text: message.text });
      } else if (message.type === "ended") {
        void close().catch(() => {});
        onEvent({ type: "ended" });
      } else if (message.type === "error") {
        fail(message.message || "Haru の推論に失敗しました。");
      }
    };
    connection.onclose = () =>
      fail("Haru の接続が切れました。サーバーの起動を確認してください。");
    connection.onerror = () => fail(serverError);
  }

  void start().catch((error: unknown) => {
    if (error instanceof DOMException && error.name === "NotAllowedError") {
      fail("ブラウザでマイクの使用を許可してから、もう一度お試しください。");
    } else if (
      error instanceof DOMException &&
      error.name === "NotFoundError"
    ) {
      fail("マイクが見つかりません。マイクを接続してもう一度お試しください。");
    } else {
      fail(error instanceof Error ? error.message : serverError);
    }
  });
  return {
    close,
    mute(muted) {
      for (const track of microphone?.getAudioTracks() ?? [])
        track.enabled = !muted;
    },
  };
}
