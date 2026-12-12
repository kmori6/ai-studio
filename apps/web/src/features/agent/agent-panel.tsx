import ArrowUpwardRoundedIcon from "@mui/icons-material/ArrowUpwardRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import MicRoundedIcon from "@mui/icons-material/MicRounded";
import RemoveRoundedIcon from "@mui/icons-material/RemoveRounded";
import StopRoundedIcon from "@mui/icons-material/StopRounded";
import {
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  Collapse,
  IconButton,
  InputBase,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material";
import { type SubmitEvent, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useObjectUrl } from "../../hooks/use-object-url";
import { submitOnEnter } from "../../lib/submit-on-enter";
import { AgentReply } from "./agent-reply";
import { type ToolProgress, useAgentChat } from "./use-agent-chat";
import { useAgentDictation } from "./use-agent-dictation";

const focusOutline = {
  "&.Mui-focusVisible": { outline: "2px solid", outlineOffset: 2 },
} as const;

const composerButton = {
  ...focusOutline,
  height: 44,
  width: 44,
  flexShrink: 0,
} as const;

function RecordingIndicator({ waveform }: { waveform: number[] }) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const startedAt = performance.now();
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((performance.now() - startedAt) / 1_000));
    }, 250);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <Stack
      direction="row"
      sx={{
        flex: 1,
        minWidth: 0,
        alignItems: "center",
        gap: 1,
        pl: 1,
        color: "error.main",
      }}
    >
      <Box
        component="svg"
        viewBox={`0 0 ${waveform.length * 5} 24`}
        fill="currentColor"
        aria-hidden="true"
        sx={{ width: 105, minWidth: 0, height: 24 }}
      >
        {waveform.map((peak, index) => {
          const x = index * 5;
          const height = 3 + Math.min(1, peak * 4) * 19;
          return (
            <rect
              key={x}
              x={x}
              y={(24 - height) / 2}
              width={2.5}
              height={height}
              rx={1.25}
            />
          );
        })}
      </Box>
      <Typography
        component="span"
        role="timer"
        aria-label="録音の経過時間"
        sx={{ fontSize: 13, fontVariantNumeric: "tabular-nums" }}
      >
        {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
      </Typography>
    </Stack>
  );
}

function Progress({ progress }: { progress: ToolProgress }) {
  const { id, operations, interrupted } = progress;
  const current = operations.findLast(({ status }) => status === "running");
  const failure = operations.findLast(({ status }) => status === "failed");
  const cancelled = operations.some(({ status }) => status === "cancelled");
  const [choice, setChoice] = useState<{
    expanded: boolean;
    failure?: string;
  }>();
  const expanded =
    (choice?.failure === failure?.id ? choice?.expanded : undefined) ??
    Boolean(failure);
  const summary =
    current?.message ??
    (interrupted
      ? "実行を中断しました"
      : failure
        ? "失敗した操作があります"
        : cancelled
          ? "完了できなかった操作があります"
          : `${operations.length}件の操作を実行しました`);

  return (
    <Box sx={{ color: "grey.700" }}>
      <ButtonBase
        aria-expanded={expanded}
        aria-controls={`operations-${id}`}
        onClick={() => setChoice({ expanded: !expanded, failure: failure?.id })}
        sx={{
          ...focusOutline,
          minHeight: 44,
          maxWidth: "100%",
          justifyContent: "flex-start",
          borderRadius: 1,
          textAlign: "left",
          gap: 1,
          px: 0.5,
        }}
      >
        {current && (
          <CircularProgress size={15} color="inherit" aria-hidden="true" />
        )}
        {!current && failure && (
          <ErrorOutlineRoundedIcon
            color="error"
            sx={{ fontSize: 17 }}
            aria-hidden="true"
          />
        )}
        <Typography component="span" aria-live="polite" sx={{ fontSize: 13 }}>
          {summary}
        </Typography>
        <ExpandMoreRoundedIcon
          aria-hidden="true"
          sx={{
            fontSize: 17,
            flexShrink: 0,
            rotate: expanded ? "180deg" : undefined,
          }}
        />
      </ButtonBase>
      <Collapse id={`operations-${id}`} in={expanded}>
        <Stack
          component="ul"
          spacing={0.75}
          sx={{ listStyle: "none", m: 0, pl: 1, py: 0.5 }}
        >
          {operations.map(({ id, message, status }) => (
            <Stack
              component="li"
              key={id}
              direction="row"
              spacing={1}
              sx={{ alignItems: "baseline" }}
            >
              <Box
                aria-hidden="true"
                sx={{
                  display: "inline-flex",
                  alignSelf: "flex-start",
                  mt: "3px",
                  minWidth: 15,
                }}
              >
                {status === "running" && (
                  <CircularProgress size={14} color="inherit" />
                )}
                {status === "completed" && (
                  <CheckRoundedIcon sx={{ fontSize: 15 }} />
                )}
                {status === "failed" && (
                  <ErrorOutlineRoundedIcon
                    color="error"
                    sx={{ fontSize: 15 }}
                  />
                )}
                {status === "cancelled" && (
                  <RemoveRoundedIcon sx={{ fontSize: 15 }} />
                )}
              </Box>
              <Typography
                sx={{
                  fontSize: 13,
                  overflowWrap: "anywhere",
                  color: status === "failed" ? "error.dark" : "inherit",
                }}
              >
                {status === "failed" && "失敗 · "}
                {status === "cancelled" ? "操作を中断しました" : message}
              </Typography>
            </Stack>
          ))}
        </Stack>
      </Collapse>
    </Box>
  );
}

function Attachment({ file, attach }: { file: File; attach: () => void }) {
  const url = useObjectUrl(file);
  if (!url) return null;
  return (
    <Paper
      variant="outlined"
      sx={{ p: 1.25, borderColor: "grey.300", minWidth: 0 }}
    >
      <Stack spacing={1}>
        <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
          {file.name}
        </Typography>
        {file.type === "image/png" ? (
          <Box
            component="img"
            src={url}
            alt="生成した画像"
            sx={{ width: "100%", maxHeight: 210, objectFit: "contain" }}
          />
        ) : (
          <Box
            component="audio"
            controls
            src={url}
            aria-label="生成した音声"
            sx={{ width: "100%" }}
          />
        )}
        <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.5 }}>
          <Button size="small" color="inherit" onClick={attach}>
            フォームに添付
          </Button>
          <Button
            size="small"
            color="inherit"
            component="a"
            href={url}
            download={file.name}
          >
            保存
          </Button>
        </Stack>
      </Stack>
    </Paper>
  );
}

export function AgentPanel({
  open,
  close,
}: {
  open: boolean;
  close: () => void;
}) {
  const { pathname } = useLocation();
  const chat = useAgentChat();
  const [draft, setDraft] = useState("");
  const timeline = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const compose = useRef<HTMLTextAreaElement>(null);
  const dictation = useAgentDictation(open, setDraft, (error) =>
    chat.add("error", error),
  );
  const recording = dictation.state !== "idle";
  const microphoneActive = dictation.state === "recording";
  const finalizing = dictation.state === "finishing";
  const dictationStatus = {
    idle: "",
    preparing: "マイクを準備中…",
    recording: "録音中",
    finishing: "音声入力を確定中",
  }[dictation.state];
  const dictationButtonLabel = finalizing
    ? dictationStatus
    : recording
      ? "音声入力を終了"
      : "音声入力";

  useEffect(() => {
    if (open) compose.current?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    if (open && chat.items.length && followLatest.current && timeline.current)
      timeline.current.scrollTop = timeline.current.scrollHeight;
  }, [chat.items, open]);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.trim() || chat.busy || recording) return;
    followLatest.current = true;
    chat.send(draft.trim(), pathname);
    setDraft("");
    compose.current?.focus();
  }

  return (
    <Paper
      component="aside"
      id="studio-agent"
      aria-label="エージェントとのチャット"
      onKeyDown={(event) => {
        if (
          event.key === "Escape" &&
          !event.nativeEvent.isComposing &&
          event.nativeEvent.keyCode !== 229
        )
          close();
      }}
      square
      elevation={0}
      sx={{
        display: open ? "flex" : "none",
        flexDirection: "column",
        position: { xs: "fixed", lg: "relative" },
        inset: { xs: "0 0 0 auto", lg: "auto" },
        width: { xs: "min(100%, 400px)", lg: "100%" },
        zIndex: { xs: (theme) => theme.zIndex.drawer, lg: "auto" },
        borderLeft: 1,
        borderColor: "grey.200",
        color: "grey.900",
        minHeight: 0,
        minWidth: 0,
      }}
    >
      <Stack
        direction="row"
        sx={{
          minHeight: 61,
          pl: 2.5,
          pr: 1.25,
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: 1,
          borderColor: "grey.200",
        }}
      >
        <Typography variant="h2" sx={{ fontSize: 15 }}>
          エージェント
        </Typography>
        <Tooltip title="チャットを閉じる">
          <IconButton
            onClick={close}
            aria-label="チャットを閉じる"
            sx={composerButton}
          >
            <CloseRoundedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>
      <Stack
        component="div"
        ref={timeline}
        role="log"
        aria-label="チャット履歴"
        onScroll={({ currentTarget }) => {
          followLatest.current =
            currentTarget.scrollHeight -
              currentTarget.scrollTop -
              currentTarget.clientHeight <
            32;
        }}
        spacing={1.5}
        sx={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          overscrollBehaviorY: "contain",
          px: 2.5,
          py: 2.5,
        }}
      >
        {chat.items.length === 0 && (
          <Typography
            variant="body2"
            sx={{ color: "grey.700", lineHeight: 1.7 }}
          >
            表示中のデモについて質問したり、サンプルを入力して試すよう頼んだりできます。
          </Typography>
        )}
        {chat.items.map((item) => {
          if (item.kind === "assistant")
            return <AgentReply key={item.id} text={item.text} />;
          if (item.kind === "progress")
            return <Progress key={item.id} progress={item} />;
          if (item.kind === "artifact")
            return (
              <Attachment
                key={item.id}
                file={item.file}
                attach={() => chat.attach(item.file)}
              />
            );
          if (item.kind === "error")
            return (
              <Stack
                key={item.id}
                role="alert"
                direction="row"
                spacing={1}
                sx={{ color: "error.dark" }}
              >
                <ErrorOutlineRoundedIcon
                  sx={{ mt: "3px", fontSize: 17 }}
                  aria-hidden="true"
                />
                <Typography
                  sx={{
                    fontSize: 13,
                    lineHeight: 1.7,
                    overflowWrap: "anywhere",
                  }}
                >
                  {item.text}
                </Typography>
              </Stack>
            );
          return (
            <Typography
              key={item.id}
              variant="body2"
              sx={{
                alignSelf: item.kind === "user" ? "flex-end" : "stretch",
                maxWidth: item.kind === "user" ? "90%" : undefined,
                bgcolor: item.kind === "user" ? "grey.100" : undefined,
                color: item.kind === "activity" ? "grey.700" : "inherit",
                fontSize: item.kind === "activity" ? 13 : 14,
                lineHeight: 1.7,
                borderRadius: 1,
                px: item.kind === "user" ? 1.5 : 0,
                py: item.kind === "user" ? 1 : 0,
                whiteSpace: "pre-wrap",
                overflowWrap: "anywhere",
              }}
            >
              {item.text}
            </Typography>
          );
        })}
      </Stack>
      <Stack
        component="form"
        onSubmit={submit}
        sx={{
          px: { xs: 1.5, sm: 2.5 },
          pt: 1.25,
          pb: "max(16px, env(safe-area-inset-bottom))",
        }}
      >
        <Stack
          sx={{
            border: 1,
            borderColor: "grey.300",
            borderRadius: 1,
            p: 0.75,
            "&:focus-within": { borderColor: "grey.600" },
          }}
        >
          <InputBase
            inputRef={compose}
            placeholder={
              microphoneActive ? "音声を入力しています…" : "メッセージを入力"
            }
            multiline
            minRows={1}
            maxRows={5}
            readOnly={recording}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={submitOnEnter}
            inputProps={{ "aria-label": "メッセージを入力", maxLength: 4_000 }}
            sx={{
              px: 1,
              pt: 0.75,
              pb: 0.5,
              fontSize: { xs: 16, sm: 14 },
              lineHeight: 1.7,
              color: "inherit",
            }}
          />
          <Stack
            direction="row"
            spacing={0.5}
            sx={{ alignItems: "center", justifyContent: "flex-end" }}
          >
            {microphoneActive && (
              <RecordingIndicator waveform={dictation.waveform} />
            )}
            <Typography
              role="status"
              sx={[
                { mr: "auto", pl: 1, fontSize: 13, color: "grey.700" },
                dictation.state !== "preparing" && {
                  position: "absolute",
                  width: "1px",
                  height: "1px",
                  p: 0,
                  overflow: "hidden",
                  clipPath: "inset(50%)",
                  whiteSpace: "nowrap",
                },
              ]}
            >
              {dictationStatus}
            </Typography>
            <Tooltip
              title={finalizing ? "" : dictationButtonLabel}
              describeChild
            >
              <span>
                <IconButton
                  aria-label={dictationButtonLabel}
                  disabled={recording ? !microphoneActive : chat.busy}
                  onClick={
                    recording
                      ? dictation.stop
                      : () => void dictation.start(draft)
                  }
                  sx={{
                    ...composerButton,
                    bgcolor: microphoneActive ? "error.main" : "grey.100",
                    color: microphoneActive ? "error.contrastText" : "grey.900",
                    "&:hover": {
                      bgcolor: microphoneActive ? "error.dark" : "grey.200",
                    },
                  }}
                >
                  {finalizing ? (
                    <CircularProgress
                      size={16}
                      color="inherit"
                      aria-hidden="true"
                    />
                  ) : recording ? (
                    <StopRoundedIcon fontSize="small" />
                  ) : (
                    <MicRoundedIcon fontSize="small" />
                  )}
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title={chat.busy ? "実行を中断" : "送信"} describeChild>
              <span>
                <IconButton
                  aria-label={chat.busy ? "実行を中断" : "送信"}
                  type={chat.busy ? "button" : "submit"}
                  onClick={chat.busy ? chat.stop : undefined}
                  disabled={!chat.busy && (!draft.trim() || recording)}
                  sx={{
                    ...composerButton,
                    bgcolor: "grey.900",
                    color: "common.white",
                    "&:hover": { bgcolor: "grey.800" },
                    "&.Mui-disabled": {
                      bgcolor: "grey.200",
                      color: "grey.600",
                    },
                    "&.Mui-focusVisible": { outlineColor: "grey.900" },
                  }}
                >
                  {chat.busy ? (
                    <StopRoundedIcon fontSize="small" />
                  ) : (
                    <ArrowUpwardRoundedIcon fontSize="small" />
                  )}
                </IconButton>
              </span>
            </Tooltip>
          </Stack>
        </Stack>
      </Stack>
    </Paper>
  );
}
