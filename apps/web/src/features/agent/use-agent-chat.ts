import { useEffect, useRef, useState } from "react";
import { BrowserPage } from "./browser-page";

type Operation = {
  id: string;
  message: string;
  status: "running" | "completed" | "failed" | "cancelled";
};

export type ToolProgress = {
  id: string;
  kind: "progress";
  operations: Operation[];
  interrupted?: boolean;
};

type ChatItem =
  | {
      id: string;
      kind: "user" | "assistant" | "activity" | "error";
      text: string;
    }
  | ToolProgress
  | { id: string; kind: "artifact"; file: File };

type Event =
  | { type: "delta"; id?: string; text: string }
  | { type: "activity" | "error"; message: string }
  | { type: "artifact"; id: string; name: string; mime: string; data: string }
  | ({ type: "operation" } & Operation)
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

type Turn = {
  id: string;
  controller: AbortController;
  page: BrowserPage;
  operations: Promise<void>;
};

function message(cause: unknown) {
  return cause instanceof Error
    ? cause.message
    : "操作を完了できませんでした。";
}

export function useAgentChat() {
  const [items, setItems] = useState<ChatItem[]>([]);
  const [busy, setBusy] = useState(false);
  const turn = useRef<Turn | null>(null);
  const connection = useRef<WebSocket | null>(null);
  const files = useRef(new Map<string, File>());

  function add(
    kind: "user" | "assistant" | "activity" | "error",
    text: string,
  ) {
    const id = crypto.randomUUID();
    setItems((previous) => [...previous, { id, kind, text }]);
  }

  function updateOperation(current: Turn, operation: Operation) {
    if (turn.current !== current || current.controller.signal.aborted) return;
    setItems((previous) => {
      const group = previous.find((item) => item.id === current.id);
      if (group?.kind !== "progress") {
        return [
          ...previous,
          { id: current.id, kind: "progress", operations: [operation] },
        ];
      }
      const operations = group.operations.some(({ id }) => id === operation.id)
        ? group.operations.map((step) =>
            step.id === operation.id ? operation : step,
          )
        : [...group.operations, operation];
      return previous.map((item) =>
        item === group ? { ...group, operations } : item,
      );
    });
  }

  function finish(interrupted = false) {
    const current = turn.current;
    current?.controller.abort();
    turn.current = null;
    if (current) {
      setItems((previous) => {
        const group = previous.find((item) => item.id === current.id);
        if (group?.kind !== "progress") {
          return interrupted
            ? [
                ...previous,
                {
                  id: current.id,
                  kind: "activity",
                  text: "実行を中断しました",
                },
              ]
            : previous;
        }
        return previous.map((item) =>
          item === group
            ? {
                ...group,
                interrupted,
                operations: group.operations.map((operation) =>
                  operation.status === "running"
                    ? { ...operation, status: "cancelled" }
                    : operation,
                ),
              }
            : item,
        );
      });
    }
    setBusy(false);
  }

  function disconnect() {
    const socket = connection.current;
    connection.current = null;
    if (socket) socket.close();
  }

  useEffect(
    () => () => {
      turn.current?.controller.abort();
      connection.current?.close();
      connection.current = null;
    },
    [],
  );

  async function handleTool(
    socket: WebSocket,
    current: Turn,
    event: Extract<Event, { type: "tool" }>,
  ) {
    const { page, controller } = current;
    const { signal } = controller;
    if (signal.aborted || connection.current !== socket) return;
    const id = `browser:${event.id}`;
    const args = event.arguments;
    const inspect = event.tool === "inspect_page";
    let label = inspect ? "画面を確認しています…" : "画面を操作しています…";
    updateOperation(current, { id, message: label, status: "running" });
    try {
      if (page.path !== event.page)
        throw new Error(
          "表示中の画面が変わりました。対象の画面で依頼してください。",
        );
      let result: object;
      if (inspect) {
        const snapshot = await page.inspect(
          args.wait_for_idle === true,
          signal,
          (progress) => {
            label = progress?.includes("合成")
              ? "音声を合成しています…"
              : "処理の完了を待っています…";
            updateOperation(current, { id, message: label, status: "running" });
          },
        );
        result = snapshot;
        label = snapshot.working
          ? "画面の処理は続いています"
          : args.wait_for_idle
            ? "処理結果を確認しました"
            : "現在の画面を確認しました";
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
        const { action, label: control } = resultOfAction;
        label =
          action === "click"
            ? `「${control}」をクリックしました`
            : action === "attach"
              ? `「${control}」にファイルを添付しました`
              : `「${control}」に入力しました`;
        result = resultOfAction;
      }
      signal.throwIfAborted();
      if (connection.current === socket) {
        updateOperation(current, { id, message: label, status: "completed" });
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
      updateOperation(current, {
        id,
        message: message(error),
        status: "failed",
      });
    }
  }

  function receive(socket: WebSocket, event: Event) {
    switch (event.type) {
      case "delta": {
        if (!event.text || turn.current?.controller.signal.aborted) break;
        const id = event.id ? `assistant:${event.id}` : crypto.randomUUID();
        setItems((previous) => {
          const existing = event.id
            ? previous.find((item) => item.id === id)
            : previous.at(-1);
          return existing?.kind === "assistant"
            ? previous.map((item) =>
                item === existing
                  ? { ...existing, text: existing.text + event.text }
                  : item,
              )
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
      case "operation": {
        const current = turn.current;
        if (current)
          updateOperation(current, {
            id: `server:${event.id}`,
            message: event.message,
            status: event.status,
          });
        break;
      }
      case "tool": {
        const current = turn.current;
        if (current)
          current.operations = current.operations.then(() =>
            handleTool(socket, current, event),
          );
        break;
      }
      case "error":
        add("error", event.message);
        finish();
        disconnect();
        break;
      case "done":
        finish(event.status === "interrupted");
        break;
    }
  }

  function send(text: string, page: string) {
    if (!text.trim() || turn.current) return;
    turn.current = {
      id: crypto.randomUUID(),
      controller: new AbortController(),
      page: new BrowserPage(page),
      operations: Promise.resolve(),
    };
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
    turn.current?.controller.abort();
    if (connection.current?.readyState === WebSocket.OPEN) {
      connection.current.send(JSON.stringify({ type: "stop" }));
    } else {
      finish(true);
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
