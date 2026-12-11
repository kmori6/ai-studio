import AddRounded from "@mui/icons-material/AddRounded";
import AttachFileRounded from "@mui/icons-material/AttachFileRounded";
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
  Chip,
  LinearProgress,
  Link,
  Paper,
  Stack,
  styled,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { submitOnEnter } from "../../lib/submit-on-enter";
import { CloudSettings } from "./cloud-settings";
import {
  initialLocalResponsesSettings,
  LocalResponsesSettings,
  localResponsesOptions,
} from "./local-responses-settings";
import { LocalSettings } from "./local-settings";
import { JsonDetails, ResponseDetails } from "./response-details";
import { ResponseOperations } from "./response-operations";
import {
  createResponseRequest,
  failureMessage,
  type Mode,
  responseText,
  runResponses,
} from "./responses-api";
import {
  type CloudModel,
  clearRequestContext,
  cloudModels,
  initialCloudSettings,
  isLocalMedia,
  type JsonObject,
  jsonObject,
  localMediaAccept,
  maxUploadBytes,
  responseSettings,
} from "./responses-settings";
import { ResponsesWebSocket } from "./responses-websocket";
import { preset } from "./settings";

const localModel = "Qwen4-35B-A3B";
const HiddenFileInput = styled("input")({
  position: "absolute",
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: "hidden",
  clipPath: "inset(50%)",
  whiteSpace: "nowrap",
});

type Attachment = { id: string; file: File };

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  reasoning?: string;
  attachments?: { id: string; name: string }[];
  responseInput?: JsonObject[];
  customInput?: boolean;
  request?: JsonObject;
  response?: JsonObject;
  events?: JsonObject[];
  activity?: string;
};

type Chat = {
  revision: number;
  messages: Message[];
  files: Attachment[];
  draft: string;
  instructions: string;
};

function emptyChat(): Chat {
  return { revision: 0, messages: [], files: [], draft: "", instructions: "" };
}

export function LlmPage() {
  const [mode, setMode] = useState<Mode>("local");
  const [chats, setChats] = useState(() => ({
    local: emptyChat(),
    cloud: emptyChat(),
  }));
  const [cloudModel, setCloudModel] = useState<CloudModel>("gpt-6-luna");
  const [cloudSettings, setCloudSettings] = useState(initialCloudSettings);
  const [localSettings, setLocalSettings] = useState(
    initialLocalResponsesSettings,
  );
  const [inputTokens, setInputTokens] = useState<number>();
  const [sampling, setSampling] = useState(() => preset("high"));
  const [phase, setPhase] = useState<"waiting" | "streaming" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const active = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const follow = useRef(true);
  const chat = chats[mode];
  const { files } = chat;
  const busy = phase !== null;
  const lastMessage = chat.messages.at(-1);
  const lastResponseId = lastMessage?.response?.id;
  const cloudPending =
    mode === "cloud" &&
    (lastMessage?.response?.status === "queued" ||
      lastMessage?.response?.status === "in_progress");
  const hasInput = Boolean(
    chat.draft.trim() ||
      files.length ||
      (mode === "cloud" ? cloudSettings : localSettings).advanced.trim(),
  );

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
    if (mode === "local") setInputTokens(undefined);
    setChats((current) => ({ ...current, [mode]: update(current[mode]) }));
  }

  function setFiles(next: Attachment[]) {
    updateChat((current) => ({ ...current, files: next }));
  }

  function startNewChat() {
    const previous = active.current;
    active.current = null;
    previous?.abort();
    setPhase(null);
    setError("");
    setNotice("新しいチャットを開始しました。");
    follow.current = true;
    updateChat((current) => ({
      ...current,
      revision: current.revision + 1,
      messages: [],
      files: [],
      draft: "",
    }));
    if (mode === "cloud") setCloudSettings(clearRequestContext);
    else setLocalSettings(clearRequestContext);
    requestAnimationFrame(() => composer.current?.focus());
  }

  function send(event: FormEvent) {
    event.preventDefault();
    void sendResponses();
  }

  async function sendResponses(outputs?: JsonObject[], count = false) {
    if (active.current || cloudPending || (!outputs && !hasInput)) return;
    const prompt = outputs ? "" : chat.draft.trim();
    const attachments = outputs ? [] : files;
    const controller = new AbortController();
    active.current = controller;
    setPhase("waiting");
    setError("");
    setNotice("");

    const user: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: outputs ? "ツールの結果を送信" : prompt,
      attachments: attachments.map(({ id, file }) => ({ id, name: file.name })),
    };
    const reply: Message = {
      id: crypto.randomUUID(),
      role: "assistant",
      content: "",
    };
    const events: JsonObject[] = [];
    const publish = () => {
      if (active.current !== controller) return;
      const next = { ...reply };
      updateChat((current) => ({
        ...current,
        messages: current.messages.map((message) =>
          message.id === reply.id ? next : message,
        ),
      }));
    };
    try {
      const { request, userInput, customInput } = await createResponseRequest({
        options:
          mode === "local"
            ? localResponsesOptions(
                localSettings,
                sampling,
                chat.instructions.trim(),
              )
            : responseSettings(
                cloudModel,
                cloudSettings,
                chat.instructions.trim(),
              ),
        prompt,
        attachments: attachments.map(({ file }) => file),
        imageDetail: mode === "cloud" ? cloudSettings.imageDetail : "",
        messages: chat.messages,
        outputs,
        mode,
      });
      if (controller.signal.aborted || active.current !== controller) {
        if (active.current === controller) setNotice("送信を停止しました。");
        return;
      }
      if (count) {
        const result = await runResponses(
          request,
          controller.signal,
          () => {},
          { mode, count },
        );
        if (active.current !== controller || controller.signal.aborted) return;
        if (typeof result.input_tokens !== "number")
          throw new Error("入力トークン数が返りませんでした。");
        setInputTokens(result.input_tokens);
        return;
      }
      user.responseInput = userInput;
      user.customInput = customInput;
      user.content ||= customInput
        ? "詳細リクエストの入力"
        : attachments.length
          ? ""
          : "会話の続きを生成";
      reply.request = request;
      follow.current = true;
      updateChat((current) => ({
        ...current,
        messages: [...current.messages, user, { ...reply }],
        draft: outputs ? current.draft : "",
        files: outputs ? current.files : [],
      }));
      const result = await runResponses(
        request,
        controller.signal,
        (event) => {
          if (active.current !== controller || controller.signal.aborted)
            return;
          events.push(event);
          if (
            [
              "response.created",
              "response.queued",
              "response.in_progress",
            ].includes(String(event.type))
          ) {
            reply.response = jsonObject(event.response);
          }
          if (
            (event.type === "response.output_text.delta" ||
              event.type === "response.refusal.delta") &&
            typeof event.delta === "string"
          ) {
            reply.content += event.delta;
          } else if (
            (event.type === "response.reasoning_summary_text.delta" ||
              event.type === "response.reasoning_text.delta") &&
            typeof event.delta === "string"
          ) {
            reply.reasoning = (reply.reasoning ?? "") + event.delta;
          } else if (event.type === "response.output_item.added") {
            const type = jsonObject(event.item)?.type;
            if (typeof type === "string") reply.activity = type;
          }
          setPhase("streaming");
          publish();
        },
        { mode, multiAgent: mode === "cloud" && cloudSettings.multiAgent },
      );
      if (controller.signal.aborted || active.current !== controller) return;
      Object.assign(reply, responseText(result, mode), {
        response: result,
        events,
        activity: undefined,
      });
      publish();
      if (mode === "local" && customInput && result.status !== "failed") {
        setLocalSettings(clearRequestContext);
      }
      if (result.status === "failed") setError(failureMessage(result));
      if (mode === "local") {
        const extra = jsonObject(request.extra_params);
        const limit =
          extra?.n_predict ?? extra?.max_tokens ?? request.max_output_tokens;
        const outputTokens = jsonObject(result.usage)?.output_tokens;
        if (typeof limit === "number" && limit > 0 && outputTokens === limit) {
          setNotice(
            `出力は設定上限の ${limit.toLocaleString()} トークンでした。`,
          );
        }
      }
    } catch (cause) {
      if (active.current !== controller) return;
      if (controller.signal.aborted) setNotice("受信を停止しました。");
      else
        setError(
          cause instanceof Error
            ? cause.message
            : "応答を取得できませんでした。",
        );
      if (
        reply.content ||
        reply.reasoning ||
        (reply.response && reply.request?.store === true)
      ) {
        reply.events = events;
        reply.activity = undefined;
        if (reply.request?.store !== true) reply.response = undefined;
        publish();
      } else if (reply.request) {
        updateChat((current) => ({
          ...current,
          messages: current.messages.filter(
            (message) => message.id !== user.id && message.id !== reply.id,
          ),
          draft: outputs ? current.draft : prompt,
        }));
        if (!outputs) setFiles(attachments);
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
      <Typography variant="h1" sx={{ flexShrink: 0 }}>
        LLM
      </Typography>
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
          label="クラウド"
          value="cloud"
          disabled={busy && mode !== "cloud"}
        />
      </Tabs>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            md:
              mode === "cloud"
                ? "minmax(0, 1fr) minmax(255px, 345px)"
                : "minmax(0, 1fr) minmax(245px, 320px)",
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
            <Stack
              direction="row"
              useFlexGap
              sx={{
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 1,
              }}
            >
              {mode === "cloud" ? (
                <TextField
                  select
                  size="small"
                  label="クラウドモデル"
                  sx={{ flex: "1 1 150px", maxWidth: 260, mt: 0.25 }}
                  value={cloudModel}
                  onChange={(event) =>
                    setCloudModel(event.target.value as CloudModel)
                  }
                  slotProps={{
                    select: { native: true },
                    inputLabel: { shrink: true },
                  }}
                  disabled={busy}
                >
                  {Object.entries(cloudModels).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </TextField>
              ) : (
                <Typography variant="h2">{localModel}</Typography>
              )}
              <Button
                type="button"
                size="small"
                variant="outlined"
                startIcon={<AddRounded />}
                onClick={startNewChat}
                sx={{ whiteSpace: "nowrap" }}
              >
                新しいチャット
              </Button>
            </Stack>
            <Typography variant="body2" color="text.secondary">
              {mode === "local" ? (
                <>
                  UD-IQ4_XS · 初回は約33 GBをダウンロードします。{" "}
                  <Link component={RouterLink} to="/models">
                    モデル管理
                  </Link>
                </>
              ) : (
                "入力と添付ファイルはクラウドに送信され、API 利用料が発生します。"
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
                        {mode === "cloud" ? "推論の要約" : "推論の内容"}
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
                  {message.attachments?.map(({ id, name }) => (
                    <Typography key={id} variant="body2">
                      添付 · {name}
                    </Typography>
                  ))}
                  {message.response &&
                    (!busy || message.id !== lastMessage?.id) && (
                      <ResponseDetails
                        result={message.response}
                        request={message.request}
                        events={message.events}
                        disabled={busy || cloudPending}
                        mode={mode}
                        onContinue={
                          message.id === lastMessage?.id
                            ? (outputs) => void sendResponses(outputs)
                            : undefined
                        }
                      />
                    )}
                  {!busy && !message.response && message.events?.length ? (
                    <JsonDetails
                      title="受信したストリーミングイベント"
                      data={message.events}
                    />
                  ) : null}
                  {assistant &&
                    !message.reasoning &&
                    !message.content &&
                    (busy || !message.response) && (
                      <Typography variant="body2" color="text.secondary">
                        {busy
                          ? (message.activity ?? "応答を待っています…")
                          : "応答の受信を停止しました。"}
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
            <Stack
              direction="row"
              useFlexGap
              sx={{
                flexWrap: "wrap",
                alignItems: "center",
                gap: 0.5,
                maxHeight: 94,
                overflowY: "auto",
              }}
            >
              <Button
                component="label"
                tabIndex={-1}
                size="small"
                startIcon={<AttachFileRounded />}
                disabled={busy || cloudPending}
                sx={{
                  "&:focus-within": {
                    outline: "2px solid",
                    outlineColor: "primary.main",
                  },
                }}
              >
                {mode === "local" ? "画像・動画を添付" : "添付"}
                <HiddenFileInput
                  type="file"
                  multiple
                  disabled={busy || cloudPending}
                  aria-label={
                    mode === "local"
                      ? "画像・動画を添付"
                      : "画像・ファイルを添付"
                  }
                  accept={mode === "local" ? localMediaAccept : undefined}
                  onChange={(event) => {
                    const next = [
                      ...files,
                      ...Array.from(event.target.files ?? [], (file) => ({
                        id: crypto.randomUUID(),
                        file,
                      })),
                    ];
                    event.target.value = "";
                    if (
                      mode === "local" &&
                      next.some(({ file }) => !isLocalMedia(file))
                    ) {
                      setError(
                        "PNG、JPEG、WebP、GIF の画像か、MP4、WebM、MOV の動画を添付してください。",
                      );
                      return;
                    }
                    if (
                      next.reduce((total, { file }) => total + file.size, 0) >
                      maxUploadBytes
                    ) {
                      setError(
                        "1 回に添付できるファイルは合計 40 MiB までです。",
                      );
                      return;
                    }
                    setFiles(next);
                    setError("");
                  }}
                />
              </Button>
              {files.map(({ id, file }) => (
                <Chip
                  key={id}
                  size="small"
                  label={file.name}
                  disabled={busy || cloudPending}
                  onDelete={() =>
                    setFiles(files.filter((item) => item.id !== id))
                  }
                />
              ))}
            </Stack>
            <Stack direction="row" sx={{ gap: 1, alignItems: "flex-end" }}>
              <TextField
                fullWidth
                multiline
                inputRef={composer}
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
                  disabled={!hasInput || (mode === "cloud" && cloudPending)}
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
            <Typography variant="h2">Responses API 設定</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Stack spacing={2}>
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
              {mode === "local" ? (
                <>
                  <LocalSettings
                    value={sampling}
                    onChange={(next) => {
                      setSampling(next);
                      setInputTokens(undefined);
                    }}
                    disabled={busy}
                  />
                  <LocalResponsesSettings
                    value={localSettings}
                    onChange={(next) => {
                      setLocalSettings(next);
                      setInputTokens(undefined);
                    }}
                    disabled={busy}
                    canCount={hasInput}
                    inputTokens={inputTokens}
                    onCount={() => void sendResponses(undefined, true)}
                  />
                </>
              ) : (
                <>
                  <CloudSettings
                    value={cloudSettings}
                    onChange={setCloudSettings}
                    disabled={busy}
                  />
                  <ResponsesWebSocket
                    model={cloudModel}
                    multiAgent={cloudSettings.multiAgent}
                  />
                  <ResponseOperations
                    key={chat.revision}
                    multiAgent={cloudSettings.multiAgent}
                    latestId={
                      typeof lastResponseId === "string"
                        ? lastResponseId
                        : undefined
                    }
                    request={
                      lastMessage?.request ?? {
                        model: cloudModel,
                        input: chat.draft.trim(),
                      }
                    }
                    disabled={busy}
                    onResult={(result) =>
                      updateChat((current) => ({
                        ...current,
                        messages: current.messages.map((message) =>
                          result.id && message.response?.id === result.id
                            ? {
                                ...message,
                                ...responseText(result),
                                response: result,
                              }
                            : message,
                        ),
                      }))
                    }
                  />
                </>
              )}
            </Stack>
          </AccordionDetails>
        </Accordion>
      </Box>
    </Stack>
  );
}
