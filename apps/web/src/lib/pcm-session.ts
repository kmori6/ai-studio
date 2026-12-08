export const realtimeSampleRate = 24000;

type StreamEvent =
  | { type: "configure" | "ready" | "done" }
  | { type: "partial"; delta: string }
  | { type: "final"; text: string }
  | { type: "error"; message: string };

export async function openPcmSession(
  path: string,
  configuration: string | ArrayBuffer,
  signal: AbortSignal,
  onPartial: (delta: string) => void,
  onFinal?: (text: string) => void,
  onAudio?: (pcm: ArrayBuffer) => void,
  { waitForConfiguration = false, timeout = 50_000, service = "クラウド" } = {},
) {
  signal.throwIfAborted();
  const url = new URL(path, window.location.href);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  const socket = new WebSocket(url);
  socket.binaryType = "arraybuffer";
  const ready = Promise.withResolvers<void>();
  const finished = Promise.withResolvers<void>();
  void finished.promise.catch(() => {});
  let timer: number;
  function close() {
    window.clearTimeout(timer);
    signal.removeEventListener("abort", abort);
    socket.close();
  }
  function fail(error: unknown) {
    ready.reject(error);
    finished.reject(error);
    close();
  }
  function abort() {
    fail(signal.reason);
  }
  signal.addEventListener("abort", abort, { once: true });
  timer = window.setTimeout(
    () => fail(new Error(`${service}との接続に時間がかかっています。`)),
    timeout,
  );
  if (!waitForConfiguration) socket.onopen = () => socket.send(configuration);
  socket.onerror = () => fail(new Error(`${service}に接続できませんでした。`));
  socket.onclose = () =>
    fail(new Error("結果を受け取る前に音声の接続が途切れました。"));
  socket.onmessage = ({ data }) => {
    try {
      if (data instanceof ArrayBuffer) {
        onAudio?.(data);
        return;
      }
      const event = JSON.parse(data) as StreamEvent;
      switch (event.type) {
        case "configure":
          if (waitForConfiguration) socket.send(configuration);
          break;
        case "ready":
          window.clearTimeout(timer);
          ready.resolve();
          break;
        case "partial":
          onPartial(event.delta);
          break;
        case "final":
          onFinal?.(event.text);
          finished.resolve();
          break;
        case "done":
          finished.resolve();
          break;
        case "error":
          fail(new Error(event.message));
          break;
      }
    } catch {
      fail(new Error("音声の処理結果を読み取れませんでした。"));
    }
  };
  await ready.promise;
  return {
    send(data: ArrayBuffer) {
      if (
        socket.readyState !== WebSocket.OPEN ||
        socket.bufferedAmount > 512_000
      ) {
        throw new Error("音声を送信できませんでした。接続を確認してください。");
      }
      socket.send(data);
    },
    commit() {
      try {
        socket.send("finish");
        timer = window.setTimeout(
          () => fail(new Error("最後の結果を受信できませんでした。")),
          45_000,
        );
      } catch (error) {
        fail(error);
      }
    },
    finished: finished.promise,
    close,
  };
}
