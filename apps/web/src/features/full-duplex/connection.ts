import {
  createOpenaiAnswer,
  type OpenaiSettings,
  parseOpenaiEvent,
} from "./openai";
import type { VoiceEvent } from "./voice-transport";

export type VoiceCall = {
  close: (graceful?: boolean) => Promise<boolean>;
  mute: (muted: boolean) => void;
};

function waitForIce(peer: RTCPeerConnection, signal: AbortSignal) {
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(10_000)]);
  return new Promise<void>((resolve, reject) => {
    function removeListeners() {
      peer.removeEventListener("icegatheringstatechange", check);
      timeout.removeEventListener("abort", abort);
    }
    function check() {
      if (peer.iceGatheringState === "complete") {
        removeListeners();
        resolve();
      }
    }
    function abort() {
      removeListeners();
      reject(new Error("WebRTC の接続候補を取得できませんでした。"));
    }
    peer.addEventListener("icegatheringstatechange", check);
    timeout.addEventListener("abort", abort, { once: true });
    if (timeout.aborted) abort();
    else check();
  });
}

type CallOptions = OpenaiSettings & {
  audio: HTMLAudioElement;
  onEvent: (event: VoiceEvent) => void;
  onPlaybackBlocked: () => void;
};

export function connectOpenai({
  audio,
  onEvent,
  onPlaybackBlocked,
  instructions,
  voice,
}: CallOptions): VoiceCall {
  const controller = new AbortController();
  const { signal } = controller;
  let microphone: MediaStream | undefined;
  let peer: RTCPeerConnection | undefined;
  let channel: RTCDataChannel | undefined;
  let handshakeTimer: ReturnType<typeof setTimeout> | undefined;
  let disconnectTimer: ReturnType<typeof setTimeout> | undefined;
  let confirmClose: ((confirmed: boolean) => void) | undefined;
  let closePromise: Promise<boolean> | undefined;

  function release() {
    controller.abort();
    clearTimeout(handshakeTimer);
    clearTimeout(disconnectTimer);
    for (const track of microphone?.getTracks() ?? []) track.stop();
    audio.pause();
    audio.srcObject = null;
  }

  function close(graceful = true): Promise<boolean> {
    if (!closePromise) {
      release();
      closePromise = (async () => {
        let confirmed = true;
        if (graceful && channel?.readyState === "open") {
          const ended = new Promise<boolean>((resolve) => {
            const timer = setTimeout(() => resolve(false), 2500);
            confirmClose = (result) => {
              clearTimeout(timer);
              resolve(result);
            };
          });
          channel.send(JSON.stringify({ type: "session.close" }));
          confirmed = await ended;
        }
        return confirmed;
      })()
        .catch(() => false)
        .finally(() => {
          channel?.close();
          peer?.close();
        });
    }
    return closePromise;
  }

  function fail(message: string) {
    if (signal.aborted) return;
    void close(false);
    onEvent({ type: "error", message });
  }

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        "マイクを使うには localhost または HTTPS から開いてください。",
      );
    }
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
    const connection = new RTCPeerConnection();
    peer = connection;
    for (const track of stream.getAudioTracks()) {
      connection.addTrack(track, stream);
      track.addEventListener("ended", () =>
        fail("マイクが切断されました。接続し直してください。"),
      );
    }
    connection.ontrack = ({ track }) => {
      if (signal.aborted || track.kind !== "audio") return;
      audio.srcObject = new MediaStream([track]);
      void audio.play().catch(() => {
        if (!signal.aborted) onPlaybackBlocked();
      });
    };
    const events = connection.createDataChannel("oai-events");
    channel = events;
    events.onmessage = ({ data }) => {
      if (typeof data !== "string") return;
      let message: unknown;
      try {
        message = JSON.parse(data);
      } catch {
        return;
      }
      if (typeof message !== "object" || message === null) return;
      const event = parseOpenaiEvent(message as Record<string, unknown>);
      if (!event) return;
      if (event.type === "ended") {
        confirmClose?.(true);
        if (!signal.aborted) {
          void close(false);
          onEvent(event);
        }
        return;
      }
      if (signal.aborted) return;
      if (event.type === "ready") clearTimeout(handshakeTimer);
      if (event.type === "error") {
        fail(event.message);
        return;
      }
      onEvent(event);
    };
    events.onclose = () => {
      confirmClose?.(false);
      fail("通話の接続が切れました。もう一度お試しください。");
    };
    connection.onconnectionstatechange = () => {
      clearTimeout(disconnectTimer);
      if (connection.connectionState === "failed") {
        fail(
          "音声を接続できませんでした。ネットワークを確認してもう一度お試しください。",
        );
      } else if (connection.connectionState === "disconnected") {
        disconnectTimer = setTimeout(
          () => fail("音声の接続が切れました。もう一度お試しください。"),
          5000,
        );
      }
    };
    await connection.setLocalDescription(await connection.createOffer());
    await waitForIce(connection, signal);
    const sdp = connection.localDescription?.sdp;
    if (!sdp) throw new Error("WebRTC の接続情報を作成できませんでした。");
    const answer = await createOpenaiAnswer(
      sdp,
      { instructions, voice },
      signal,
    );
    signal.throwIfAborted();
    handshakeTimer = setTimeout(
      () => fail("通話を開始できませんでした。もう一度お試しください。"),
      15_000,
    );
    await connection.setRemoteDescription({ type: "answer", sdp: answer });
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
      fail(
        error instanceof Error ? error.message : "通話を開始できませんでした。",
      );
    }
  });

  return {
    close,
    mute(muted) {
      microphone?.getAudioTracks().forEach((track) => {
        track.enabled = !muted;
      });
    },
  };
}
