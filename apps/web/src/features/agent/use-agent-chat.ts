import { useEffect, useRef, useState } from "react";
import { BrowserPage } from "./browser-page";

export type ChatItem =
  | {
      id: string;
      kind: "user" | "assistant" | "activity" | "error";
      text: string;
    }
  | { id: string; kind: "artifact"; file: File };

type Event =
  | { type: "delta"; text: string }
  | { type: "activity" | "error"; message: string }
  | { type: "artifact"; id: string; name: string; mime: string; data: string }
  | {
      type: "tool";
      id: number;
      tool: "inspect_page" | "operate_page";
      page: string;
      arguments: {
        action?: string;
        target?: string;
        value?: string;
        artifact_id?: string;
        wait_for_idle?: boolean;
      };
    }
  | { type: "done"; status: string };

function message(cause: unknown) {
  return cause instanceof Error
    ? cause.message
    : "操作を完了できませんでした。";
}

export function useAgentChat() {
  const [items, setItems] = useState<ChatItem[]>([]);
  const [busy, setBusy] = useState(false);
  const target = useRef<BrowserPage | null>(null);
  const turn = useRef<AbortController | null>(null);
  const connection = useRef<WebSocket | null>(null);
  const files = useRef(new Map<string, File>());
  const operations = useRef(Promise.resolve());

  function add(
    kind: "user" | "assistant" | "activity" | "error",
    text: string,
  ) {
    const id = crypto.randomUUID();
    setItems((previous) => [...previous, { id, kind, text }]);
  }

  function finish() {
    turn.current?.abort();
    turn.current = null;
    target.current = null;
    setBusy(false);
  }

  function disconnect() {
    const socket = connection.current;
    connection.current = null;
    if (socket) socket.close();
  }

  useEffect(
    () => () => {
      turn.current?.abort();
      connection.current?.close();
      connection.current = null;
    },
    [],
  );

  async function handleTool(
    socket: WebSocket,
    event: Extract<Event, { type: "tool" }>,
  ) {
    const page = target.current;
    const signal = turn.current?.signal;
    try {
      if (!page || page.path !== event.page || !signal || signal.aborted)
        throw new Error(
          "表示中の画面が変わりました。対象の画面で依頼してください。",
        );
      const args = event.arguments;
      let result: object;
      if (event.tool === "inspect_page") {
        result = await page.inspect(args.wait_for_idle === true, signal);
      } else {
        if (typeof args.action !== "string" || typeof args.target !== "string")
          throw new Error("操作する項目を指定してください。");
        const resultOfAction = await page.operate(
          args.action,
          args.target,
          args.value,
          typeof args.artifact_id === "string"
            ? files.current.get(args.artifact_id)
            : undefined,
          signal,
        );
        const { action, label } = resultOfAction;
        add(
          "activity",
          action === "click"
            ? `「${label}」をクリックしました`
            : action === "attach"
              ? `「${label}」にファイルを添付しました`
              : `「${label}」に入力しました`,
        );
        result = resultOfAction;
      }
      signal.throwIfAborted();
      if (connection.current === socket) {
        socket.send(
          JSON.stringify({
            type: "tool_result",
            id: event.id,
            success: true,
            result,
          }),
        );
      }
    } catch (error) {
      if (
        connection.current === socket &&
        socket.readyState === WebSocket.OPEN
      ) {
        socket.send(
          JSON.stringify({
            type: "tool_result",
            id: event.id,
            success: false,
            result: { error: message(error) },
          }),
        );
      }
      if (!signal?.aborted) add("activity", message(error));
    }
  }

  function receive(socket: WebSocket, event: Event) {
    switch (event.type) {
      case "delta": {
        const id = crypto.randomUUID();
        setItems((previous) => {
          const last = previous.at(-1);
          return last?.kind === "assistant"
            ? [
                ...previous.slice(0, -1),
                { ...last, text: last.text + event.text },
              ]
            : [...previous, { id, kind: "assistant", text: event.text }];
        });
        break;
      }
      case "artifact": {
        const bytes = Uint8Array.from(atob(event.data), (byte) =>
          byte.charCodeAt(0),
        );
        const file = new File([bytes], event.name, {
          type: event.mime,
        });
        files.current.set(event.id, file);
        setItems((previous) => [
          ...previous,
          { id: event.id, kind: "artifact", file },
        ]);
        break;
      }
      case "activity":
        add("activity", event.message);
        break;
      case "tool":
        operations.current = operations.current.then(() =>
          handleTool(socket, event),
        );
        break;
      case "error":
        add("error", event.message);
        finish();
        disconnect();
        break;
      case "done":
        if (event.status === "interrupted")
          add("activity", "エージェントの実行を中断しました");
        finish();
        break;
    }
  }

  function send(text: string, page: string) {
    if (!text.trim() || turn.current) return;
    target.current = new BrowserPage(page);
    turn.current = new AbortController();
    setBusy(true);
    add("user", text);
    const payload = JSON.stringify({
      type: "start",
      text,
      page,
    });
    if (connection.current?.readyState === WebSocket.OPEN) {
      connection.current.send(payload);
      return;
    }
    const url = new URL("/api/agent/chat", window.location.href);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(url);
    connection.current = socket;
    let opened = false;
    socket.onopen = () => {
      opened = true;
      if (connection.current === socket) socket.send(payload);
    };
    socket.onmessage = ({ data }) => {
      if (connection.current !== socket) return;
      try {
        receive(socket, JSON.parse(data) as Event);
      } catch {
        add("error", "エージェントの応答を読み取れませんでした。");
        finish();
        disconnect();
      }
    };
    socket.onclose = () => {
      if (connection.current !== socket) return;
      connection.current = null;
      if (turn.current)
        add(
          "error",
          opened
            ? "エージェントとの接続が途切れました。"
            : "エージェント用 API に接続できません。API が起動しているか確認してください。",
        );
      finish();
    };
  }

  function stop() {
    turn.current?.abort();
    if (connection.current?.readyState === WebSocket.OPEN) {
      connection.current.send(JSON.stringify({ type: "stop" }));
    } else {
      finish();
      disconnect();
    }
  }

  function attach(file: File) {
    try {
      new BrowserPage(window.location.pathname).attach(file);
      add("activity", `${file.name} をフォームに添付しました`);
    } catch (error) {
      add("error", message(error));
    }
  }

  return { items, busy, send, stop, attach, add };
}
