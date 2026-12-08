import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import MicRoundedIcon from "@mui/icons-material/MicRounded";
import StopRoundedIcon from "@mui/icons-material/StopRounded";
import {
  Alert,
  Box,
  Button,
  IconButton,
  LinearProgress,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { type SubmitEvent, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useObjectUrl } from "../../hooks/use-object-url";
import { submitOnEnter } from "../../lib/submit-on-enter";
import { useAgentChat } from "./use-agent-chat";
import { useAgentDictation } from "./use-agent-dictation";

function Attachment({ file, attach }: { file: File; attach: () => void }) {
  const url = useObjectUrl(file);
  if (!url) return null;
  return (
    <Paper variant="outlined" sx={{ p: 1.25 }}>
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
          <Button size="small" onClick={attach}>
            フォームに添付
          </Button>
          <Button size="small" component="a" href={url} download={file.name}>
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
  const compose = useRef<HTMLTextAreaElement>(null);
  const dictation = useAgentDictation(open, setDraft, (error) =>
    chat.add("error", error),
  );
  const recording = dictation.state !== "idle";

  useEffect(() => {
    if (open) compose.current?.focus();
  }, [open]);
  useEffect(() => {
    if (chat.items.length && timeline.current)
      timeline.current.scrollTop = timeline.current.scrollHeight;
  }, [chat.items]);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.trim() || chat.busy || recording) return;
    chat.send(draft.trim(), pathname);
    setDraft("");
  }

  return (
    <Paper
      component="aside"
      id="studio-agent"
      aria-label="エージェントとのチャット"
      square
      elevation={0}
      sx={{
        display: open ? "flex" : "none",
        flexDirection: "column",
        position: { xs: "fixed", lg: "relative" },
        inset: { xs: "0 0 0 auto", lg: "auto" },
        width: { xs: "min(100%, 390px)", lg: "100%" },
        zIndex: { xs: (theme) => theme.zIndex.drawer, lg: "auto" },
        boxShadow: { xs: 6, lg: "none" },
        borderLeft: 1,
        borderColor: "divider",
        minHeight: 0,
        minWidth: 0,
      }}
    >
      <Stack
        direction="row"
        sx={{
          p: 1.5,
          pl: 2,
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: 1,
          borderColor: "divider",
        }}
      >
        <Typography variant="h2">エージェント</Typography>
        <IconButton size="small" onClick={close} aria-label="チャットを閉じる">
          <CloseRoundedIcon />
        </IconButton>
      </Stack>
      <Stack
        component="div"
        ref={timeline}
        role="log"
        aria-label="チャット履歴"
        spacing={1.25}
        sx={{ flex: 1, minHeight: 0, overflowY: "auto", p: 1.5 }}
      >
        {chat.items.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            入力の仕方を相談したり、例を作って試すよう頼んだりできます。
          </Typography>
        )}
        {chat.items.map((item) => {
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
              <Alert key={item.id} severity="error">
                {item.text}
              </Alert>
            );
          return (
            <Typography
              key={item.id}
              variant={item.kind === "activity" ? "caption" : "body2"}
              color={
                item.kind === "activity" ? "text.secondary" : "text.primary"
              }
              sx={{
                alignSelf: item.kind === "user" ? "flex-end" : "stretch",
                bgcolor: item.kind === "user" ? "primary.light" : "transparent",
                borderRadius: 2,
                p: item.kind === "user" ? 1.25 : 0,
                whiteSpace: "pre-wrap",
                overflowWrap: "anywhere",
              }}
            >
              {item.text}
            </Typography>
          );
        })}
        {chat.busy && <LinearProgress aria-label="エージェントが実行中" />}
      </Stack>
      <Stack
        component="form"
        onSubmit={submit}
        spacing={0.75}
        sx={{ p: 1.5, borderTop: 1, borderColor: "divider" }}
      >
        <TextField
          inputRef={compose}
          label="エージェントに依頼"
          multiline
          minRows={2}
          maxRows={4}
          size="small"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={submitOnEnter}
          slotProps={{ htmlInput: { maxLength: 4_000, readOnly: recording } }}
        />
        <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
          {recording ? (
            <IconButton
              size="small"
              aria-label="音声入力を終了"
              disabled={dictation.state !== "recording"}
              onClick={dictation.stop}
            >
              <StopRoundedIcon />
            </IconButton>
          ) : (
            <IconButton
              size="small"
              aria-label="音声入力"
              disabled={chat.busy}
              onClick={() => void dictation.start(draft)}
            >
              <MicRoundedIcon />
            </IconButton>
          )}
          {recording && (
            <Typography variant="caption" role="status">
              {dictation.state === "recording"
                ? "録音中"
                : dictation.state === "connecting"
                  ? "接続中"
                  : "書き起こし中"}
            </Typography>
          )}
          <Box sx={{ flex: 1 }} />
          {chat.busy ? (
            <Button size="small" onClick={chat.stop}>
              中断
            </Button>
          ) : (
            <Button
              size="small"
              variant="contained"
              type="submit"
              disabled={!draft.trim() || recording}
            >
              送信
            </Button>
          )}
        </Stack>
      </Stack>
    </Paper>
  );
}
