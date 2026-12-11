import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Link,
  Stack,
  Typography,
} from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { JsonEditor } from "./cloud-settings";
import { JsonDetails } from "./response-details";
import {
  type CloudModel,
  type JsonObject,
  jsonObject,
  parseObject,
} from "./responses-settings";

export function ResponsesWebSocket({
  model,
  multiAgent,
}: {
  model: CloudModel;
  multiAgent: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<
    "disconnected" | "connecting" | "connected"
  >("disconnected");
  const [draft, setDraft] = useState("");
  const [events, setEvents] = useState<{ id: string; event: JsonObject }[]>([]);
  const [error, setError] = useState("");
  const active = useRef<WebSocket | null>(null);

  useEffect(
    () => () => {
      active.current?.close();
      active.current = null;
    },
    [],
  );

  function disconnect() {
    const socket = active.current;
    active.current = null;
    socket?.close();
    setState("disconnected");
  }

  function connect() {
    if (active.current) return;
    const url = new URL("/api/llm/cloud/websocket", window.location.href);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    if (multiAgent) url.searchParams.set("multi_agent", "true");
    const socket = new WebSocket(url);
    active.current = socket;
    setError("");
    setState("connecting");

    socket.addEventListener("open", () => {
      if (active.current === socket) setState("connected");
    });
    socket.addEventListener("message", (message) => {
      if (active.current !== socket) return;
      try {
        const event = jsonObject(JSON.parse(String(message.data)));
        if (event) {
          const entry = { id: crypto.randomUUID(), event };
          setEvents((previous) => [...previous.slice(-199), entry]);
        }
      } catch {
        setError("受信した WebSocket イベントを解析できませんでした。");
      }
    });
    socket.addEventListener("error", () => {
      if (active.current === socket)
        setError("WebSocket に接続できませんでした。");
    });
    socket.addEventListener("close", () => {
      if (active.current === socket) disconnect();
    });
  }

  function send() {
    const socket = active.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    try {
      const event = parseObject(draft.trim(), "送信イベント");
      if (typeof event.type !== "string")
        throw new Error("送信イベントに type を指定してください。");
      socket.send(JSON.stringify(event));
      setError("");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "イベントを送信できませんでした。",
      );
    }
  }

  return (
    <>
      <Button size="small" variant="outlined" onClick={() => setOpen(true)}>
        WebSocket を試す
      </Button>
      <Dialog
        open={open}
        onClose={() => {
          disconnect();
          setOpen(false);
        }}
        fullWidth
        maxWidth="md"
        aria-labelledby="responses-ws-title"
      >
        <DialogTitle id="responses-ws-title">
          Responses API WebSocket
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={1.5}>
            <Stack
              direction="row"
              sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}
            >
              <Typography role="status" variant="body2">
                {
                  {
                    disconnected: "未接続",
                    connecting: "接続中…",
                    connected: "接続済み",
                  }[state]
                }
              </Typography>
              {state === "disconnected" ? (
                <Button size="small" variant="outlined" onClick={connect}>
                  接続
                </Button>
              ) : (
                <Button size="small" variant="outlined" onClick={disconnect}>
                  切断
                </Button>
              )}
              <Link
                href="https://developers.openai.com/api/reference/resources/responses/websocket-events"
                variant="body2"
                target="_blank"
                rel="noreferrer"
              >
                イベントのリファレンス
              </Link>
            </Stack>
            <JsonEditor
              label="送信イベント JSON"
              value={draft}
              onChange={setDraft}
              disabled={false}
              helperText="同じ接続で response.create や継続・制御イベントを送信できます。"
            />
            <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
              <Button
                size="small"
                disabled={Boolean(draft.trim())}
                onClick={() =>
                  setDraft(
                    JSON.stringify(
                      {
                        type: "response.create",
                        model,
                        store: false,
                        input: "Reply with exactly: WS_OK",
                      },
                      null,
                      2,
                    ),
                  )
                }
              >
                生成イベントの例を読み込む
              </Button>
              <Button
                size="small"
                variant="contained"
                disabled={state !== "connected" || !draft.trim()}
                onClick={send}
              >
                イベントを送信
              </Button>
            </Stack>
            {error && <Alert severity="error">{error}</Alert>}
            {events.length > 0 && (
              <Stack spacing={0.75} sx={{ maxHeight: 320, overflow: "auto" }}>
                <Typography variant="body2">
                  直近の受信イベント · {events.length} 件
                </Typography>
                {events.map(({ id, event }) => (
                  <JsonDetails
                    key={id}
                    title={String(event.type ?? "event")}
                    data={event}
                  />
                ))}
              </Stack>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={!events.length} onClick={() => setEvents([])}>
            履歴を消去
          </Button>
          <Button
            onClick={() => {
              disconnect();
              setOpen(false);
            }}
          >
            閉じる
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
