import ChatBubbleOutlineRounded from "@mui/icons-material/ChatBubbleOutlineRounded";
import ExpandMoreRounded from "@mui/icons-material/ExpandMoreRounded";
import SendRounded from "@mui/icons-material/SendRounded";
import StopRounded from "@mui/icons-material/StopRounded";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  LinearProgress,
  Link,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { submitOnEnter } from "../../lib/submit-on-enter";
import { type Mode, streamChat } from "./chat-api";
import { LocalSettings } from "./local-settings";
import { parseSettings, preset } from "./settings";

const localModel = "Qwen4-35B-A3B";
const defaultCloudModel = "gpt-6-luna";

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  reasoning?: string;
};

type Chat = {
  messages: Message[];
  draft: string;
  instructions: string;
};

function emptyChat(): Chat {
  return { messages: [], draft: "", instructions: "" };
}

export function LlmPage() {
  const [mode, setMode] = useState<Mode>("local");
  const [chats, setChats] = useState(() => ({
    local: emptyChat(),
    cloud: emptyChat(),
  }));
  const [cloudModel, setCloudModel] = useState(defaultCloudModel);
  const [sampling, setSampling] = useState(() => preset("high"));
  const [phase, setPhase] = useState<"waiting" | "streaming" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const active = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const chat = chats[mode];
  const busy = phase !== null;

  useEffect(
    () => () => {
      active.current?.abort();
      active.current = null;
    },
    [],
  );

  useEffect(() => {
    const element = log.current;
    if (element && follow.current) {
      element.scrollTop = chat.messages.length ? element.scrollHeight : 0;
    }
  }, [chat.messages]);

  function updateChat(update: (chat: Chat) => Chat) {
    setChats((current) => ({ ...current, [mode]: update(current[mode]) }));
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    const prompt = chat.draft.trim();
    if (!prompt || active.current) return;
    const model = cloudModel.trim();
    let settings: ReturnType<typeof parseSettings> | undefined;
    try {
      if (mode === "local") settings = parseSettings(sampling);
      else if (!model)
        throw new Error("OpenAI のモデル ID を入力してください。");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "設定を確認してください。",
      );
      return;
    }

    const user: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: prompt,
    };
    const reply: Message = {
      id: crypto.randomUUID(),
      role: "assistant",
      content: "",
    };
    const messages = [...chat.messages, user].map(
      ({ role, content, reasoning }) => ({
        role,
        content,
        ...(settings?.preserve_thinking && reasoning
          ? { reasoning_content: reasoning }
          : {}),
      }),
    );
    const instructions = chat.instructions.trim();
    const payload = settings
      ? {
          settings,
          messages: instructions
            ? [{ role: "system", content: instructions }, ...messages]
            : messages,
        }
      : { model, instructions, messages };

    const controller = new AbortController();
    active.current = controller;
    setPhase("waiting");
    setError("");
    setNotice("");
    follow.current = true;
    updateChat((current) => ({
      ...current,
      messages: [...current.messages, user, { ...reply }],
      draft: "",
    }));

    try {
      const truncated = await streamChat(
        mode,
        payload,
        controller.signal,
        (delta) => {
          if (active.current !== controller || controller.signal.aborted)
            return;
          reply.content += delta.text ?? "";
          if (delta.reasoning)
            reply.reasoning = (reply.reasoning ?? "") + delta.reasoning;
          setPhase("streaming");
          const next = { ...reply };
          updateChat((current) => ({
            ...current,
            messages: current.messages.map((message) =>
              message.id === reply.id ? next : message,
            ),
          }));
        },
      );
      if (active.current === controller && !controller.signal.aborted) {
        if (!reply.content && !reply.reasoning)
          throw new Error("モデルからテキストが返りませんでした。");
        if (truncated)
          setNotice(
            "出力上限に達しました。続きが必要な場合は追加で質問できます。",
          );
      }
    } catch (cause) {
      if (active.current !== controller) return;
      if (controller.signal.aborted) setNotice("生成を停止しました。");
      else
        setError(
          cause instanceof Error
            ? cause.message
            : "応答を取得できませんでした。",
        );
      if (!reply.content && !reply.reasoning) {
        updateChat((current) => ({
          ...current,
          messages: current.messages.filter(
            (message) => message.id !== reply.id && message.id !== user.id,
          ),
          draft: prompt,
        }));
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        setPhase(null);
      }
    }
  }

  return (
    <Stack spacing={1.25} sx={{ height: { md: "100%" }, minHeight: 0 }}>
      <Stack
        direction="row"
        spacing={1}
        sx={{
          alignItems: "center",
          flexShrink: 0,
          justifyContent: "space-between",
          flexWrap: "wrap",
          rowGap: 1,
        }}
      >
        <Typography variant="h1">LLM</Typography>
        <Button
          variant="outlined"
          disabled={busy || !chat.messages.length}
          onClick={() => {
            updateChat((current) => ({ ...current, messages: [] }));
            setNotice("");
            setError("");
          }}
        >
          新しいチャット
        </Button>
      </Stack>
      <Tabs
        value={mode}
        aria-label="実行先"
        onChange={(_, value: Mode) => {
          setMode(value);
          setError("");
          setNotice("");
          follow.current = true;
        }}
        sx={{ borderBottom: 1, borderColor: "divider", flexShrink: 0 }}
      >
        <Tab
          id="llm-local-tab"
          aria-controls="llm-chat"
          label="ローカル"
          value="local"
          disabled={busy && mode !== "local"}
        />
        <Tab
          id="llm-cloud-tab"
          aria-controls="llm-chat"
          label="OpenAI"
          value="cloud"
          disabled={busy && mode !== "cloud"}
        />
      </Tabs>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            md: "minmax(0, 1fr) minmax(230px, 300px)",
          },
          gridTemplateRows: { md: "minmax(0, 1fr)" },
          gap: 1.5,
          flex: 1,
          minHeight: 0,
          alignItems: { xs: "start", md: "stretch" },
        }}
      >
        <Paper
          id="llm-chat"
          role="tabpanel"
          aria-labelledby={`llm-${mode}-tab`}
          variant="outlined"
          sx={{
            minWidth: 0,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          <Stack
            spacing={0.5}
            sx={{
              p: 1.5,
              flexShrink: 0,
              borderBottom: 1,
              borderColor: "divider",
            }}
          >
            <Typography variant="h2">
              {mode === "local" ? localModel : cloudModel || "OpenAI"}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {mode === "local" ? (
                <>
                  UD-IQ4_XS · 初回は約32 GBをダウンロードします。{" "}
                  <Link component={RouterLink} to="/models">
                    モデル管理
                  </Link>
                </>
              ) : (
                "このチャットの内容は OpenAI に送信され、API 利用料が発生します。"
              )}
            </Typography>
          </Stack>
          <Stack
            ref={log}
            onScroll={(event) => {
              const element = event.currentTarget;
              follow.current =
                element.scrollHeight -
                  element.scrollTop -
                  element.clientHeight <
                60;
            }}
            aria-label="チャット履歴"
            spacing={2}
            sx={{
              p: 1.5,
              flex: 1,
              minHeight: { xs: 150, md: 0 },
              maxHeight: { xs: "52vh", md: "none" },
              overflowY: "auto",
            }}
          >
            {chat.messages.length === 0 && (
              <Stack
                spacing={1}
                sx={{
                  alignItems: "center",
                  justifyContent: "center",
                  flex: 1,
                  color: "text.secondary",
                  textAlign: "center",
                }}
              >
                <ChatBubbleOutlineRounded color="primary" aria-hidden="true" />
                <Typography>質問を入力して会話を始める</Typography>
              </Stack>
            )}
            {chat.messages.map((message) => {
              const assistant = message.role === "assistant";
              return (
                <Stack
                  key={message.id}
                  spacing={0.5}
                  component="article"
                  sx={{
                    p: 1.5,
                    borderRadius: 2,
                    bgcolor: assistant ? "action.hover" : "primary.light",
                    alignSelf: assistant ? "flex-start" : "flex-end",
                    maxWidth: "100%",
                    minWidth: 0,
                  }}
                >
                  <Typography variant="caption" sx={{ fontWeight: 700 }}>
                    {assistant ? "モデル" : "あなた"}
                  </Typography>
                  {message.reasoning && (
                    <Box
                      component="details"
                      sx={{ color: "text.secondary", overflowWrap: "anywhere" }}
                    >
                      <Typography
                        component="summary"
                        variant="body2"
                        sx={{ cursor: "pointer" }}
                      >
                        推論の内容
                      </Typography>
                      <Typography
                        variant="body2"
                        sx={{ whiteSpace: "pre-wrap", mt: 0.5 }}
                      >
                        {message.reasoning}
                      </Typography>
                    </Box>
                  )}
                  {message.content && (
                    <Typography
                      sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
                    >
                      {message.content}
                    </Typography>
                  )}
                  {!message.reasoning && !message.content && (
                    <Typography variant="body2" color="text.secondary">
                      応答を待っています…
                    </Typography>
                  )}
                </Stack>
              );
            })}
          </Stack>
          {busy && (
            <Box role="status" sx={{ px: 2 }}>
              <Typography variant="caption" color="text.secondary">
                {phase === "waiting" ? "モデルの準備中…" : "応答を生成中…"}
              </Typography>
              <LinearProgress aria-label="応答の進行状況" />
            </Box>
          )}
          <Stack
            component="form"
            onSubmit={send}
            noValidate
            spacing={1}
            sx={{ p: 1.5, flexShrink: 0, borderTop: 1, borderColor: "divider" }}
          >
            {error && <Alert severity="error">{error}</Alert>}
            {notice && <Alert severity="info">{notice}</Alert>}
            <Stack direction="row" sx={{ gap: 1, alignItems: "flex-end" }}>
              <TextField
                fullWidth
                multiline
                minRows={2}
                maxRows={6}
                label="メッセージ"
                value={chat.draft}
                onChange={(event) =>
                  updateChat((current) => ({
                    ...current,
                    draft: event.target.value,
                  }))
                }
                onKeyDown={submitOnEnter}
                slotProps={{
                  htmlInput: {
                    maxLength: 32_000,
                    "aria-describedby": "llm-message-shortcuts",
                  },
                }}
                disabled={busy}
              />
              {busy ? (
                <Button
                  type="button"
                  color="error"
                  variant="outlined"
                  startIcon={<StopRounded />}
                  sx={{ flexShrink: 0, whiteSpace: "nowrap" }}
                  onClick={() => active.current?.abort()}
                >
                  停止
                </Button>
              ) : (
                <Button
                  type="submit"
                  variant="contained"
                  endIcon={<SendRounded />}
                  sx={{ flexShrink: 0, whiteSpace: "nowrap" }}
                  disabled={!chat.draft.trim()}
                >
                  送信
                </Button>
              )}
            </Stack>
            <Typography
              id="llm-message-shortcuts"
              variant="caption"
              color="text.secondary"
            >
              Enter で送信 · Shift+Enter で改行
            </Typography>
          </Stack>
        </Paper>
        <Accordion
          disableGutters
          defaultExpanded
          variant="outlined"
          sx={{
            alignSelf: "start",
            maxHeight: { md: "100%" },
            minWidth: 0,
            overflowY: { md: "auto" },
            borderRadius: 2,
            "&::before": { display: "none" },
          }}
        >
          <AccordionSummary
            expandIcon={<ExpandMoreRounded />}
            id="llm-config"
            aria-controls="llm-config-panel"
          >
            <Typography variant="h2">
              {mode === "local" ? "生成設定" : "OpenAI 設定"}
            </Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Stack spacing={2}>
              {mode === "cloud" && (
                <TextField
                  label="OpenAI モデル ID"
                  value={cloudModel}
                  onChange={(event) => setCloudModel(event.target.value)}
                  helperText={`初期値は ${defaultCloudModel}。Responses API 対応のモデル ID を指定できます。`}
                  slotProps={{ htmlInput: { maxLength: 128 } }}
                  disabled={busy}
                />
              )}
              <TextField
                label="システム指示"
                value={chat.instructions}
                onChange={(event) =>
                  updateChat((current) => ({
                    ...current,
                    instructions: event.target.value,
                  }))
                }
                placeholder="例　回答は日本語で、結論から説明する"
                slotProps={{
                  inputLabel: { shrink: true },
                  htmlInput: { maxLength: 8_000 },
                }}
                multiline
                minRows={2}
                disabled={busy}
              />
              {mode === "local" && (
                <LocalSettings
                  value={sampling}
                  onChange={setSampling}
                  disabled={busy}
                />
              )}
            </Stack>
          </AccordionDetails>
        </Accordion>
      </Box>
    </Stack>
  );
}
