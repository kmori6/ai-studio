import MicOffRounded from "@mui/icons-material/MicOffRounded";
import MicRounded from "@mui/icons-material/MicRounded";
import StopRounded from "@mui/icons-material/StopRounded";
import VolumeUpRounded from "@mui/icons-material/VolumeUpRounded";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Divider,
  FormControlLabel,
  Link,
  MenuItem,
  Paper,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { HaruReference, type ReferenceAudio } from "./haru-reference";
import { type Mode, useConversation } from "./use-conversation";
import { useReferenceRecording } from "./use-reference-recording";

const modelNames = { openai: "GPT-Live-1.1", haru: "Haru-4B" };
const statusLabels = {
  idle: "待機中",
  connecting: "接続中",
  active: "通話中",
  stopping: "終了処理中",
  ended: "通話終了",
};

function Transcript({
  title,
  text,
  placeholder,
}: {
  title: string;
  text: string;
  placeholder: string;
}) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="subtitle2" component="h3" sx={{ mb: 1 }}>
        {title}
      </Typography>
      <Typography
        color={text ? "text.primary" : "text.secondary"}
        sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
      >
        {text || placeholder}
      </Typography>
    </Box>
  );
}

const firstInstructions = {
  haru: "自然な日本語で雑談する。話し手の言葉を聞きながら、短い相槌や質問を返す。",
  openai:
    "自然な日本語で会話してください。返答は短めにして、話し相手の質問に答えてください。",
};

export function FullDuplexPage() {
  const [mode, setMode] = useState<Mode>("haru");
  const [instructions, setInstructions] = useState(firstInstructions);
  const [speakFirst, setSpeakFirst] = useState(false);
  const [voice, setVoice] = useState("marin");
  const [reference, setReference] = useState<ReferenceAudio | null>(null);
  const recording = useReferenceRecording((file) => setReference({ file }));
  const recordingBusy = recording.phase !== "idle";
  const call = useConversation();
  const busy =
    call.phase === "connecting" ||
    call.phase === "active" ||
    call.phase === "stopping";
  const providerLabel = modelNames[mode];

  return (
    <Stack spacing={1.5}>
      <Stack spacing={0.5}>
        <Typography variant="h1">フルデュプレックス</Typography>
        <Typography color="text.secondary">
          AI と音声で通話し、相槌や話の途中での割り込みを試せます。
        </Typography>
      </Stack>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            md: "minmax(0, 1fr) minmax(0, 0.85fr)",
          },
          gap: 1.5,
          alignItems: "start",
        }}
      >
        <Paper variant="outlined" sx={{ overflow: "hidden" }}>
          <Tabs
            value={mode}
            onChange={(_, next: Mode) => {
              setMode(next);
              call.reset();
            }}
            aria-label="音声モデル"
            variant="fullWidth"
            sx={{ px: { xs: 0, sm: 2 } }}
          >
            <Tab
              id="tab-openai"
              aria-controls="call-panel"
              label="GPT-Live-1.1（クラウド）"
              value="openai"
              disabled={(busy || recordingBusy) && mode !== "openai"}
            />
            <Tab
              id="tab-haru"
              aria-controls="call-panel"
              label="Haru-4B（ローカル）"
              value="haru"
              disabled={busy && mode !== "haru"}
            />
          </Tabs>
          <Divider />
          <Stack
            id="call-panel"
            role="tabpanel"
            aria-labelledby={`tab-${mode}`}
            spacing={1.25}
            sx={{ p: { xs: 1.5, sm: 2 } }}
          >
            <Stack
              direction="row"
              spacing={1}
              sx={{ alignItems: "center" }}
              role="status"
            >
              {call.phase === "connecting" || call.phase === "stopping" ? (
                <CircularProgress size={13} aria-hidden="true" />
              ) : (
                <Box
                  sx={{
                    width: 9,
                    height: 9,
                    borderRadius: "50%",
                    bgcolor:
                      call.phase === "active"
                        ? "success.main"
                        : "text.disabled",
                  }}
                />
              )}
              <Typography variant="subtitle2">
                {statusLabels[call.phase]}
              </Typography>
            </Stack>

            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
              {busy ? (
                <Button
                  variant="contained"
                  color="error"
                  size="large"
                  startIcon={<StopRounded />}
                  disabled={call.phase === "stopping"}
                  onClick={() => void call.stop()}
                >
                  {call.phase === "connecting"
                    ? "接続をキャンセル"
                    : "通話を終了"}
                </Button>
              ) : (
                <Button
                  variant="contained"
                  size="large"
                  startIcon={<MicRounded />}
                  disabled={recordingBusy}
                  onClick={() =>
                    call.start(mode, {
                      reference: reference?.file ?? null,
                      instructions: instructions[mode],
                      speakFirst,
                      voice,
                    })
                  }
                >
                  通話を開始
                </Button>
              )}
              {call.phase === "active" && (
                <Button
                  variant={call.muted ? "contained" : "outlined"}
                  startIcon={call.muted ? <MicOffRounded /> : <MicRounded />}
                  aria-label="マイクをミュート"
                  aria-pressed={call.muted}
                  onClick={call.toggleMute}
                >
                  {call.muted ? "ミュート解除" : "マイクをミュート"}
                </Button>
              )}
              {call.playbackBlocked && (
                <Button
                  variant="outlined"
                  startIcon={<VolumeUpRounded />}
                  onClick={() => void call.play()}
                >
                  音声を再生
                </Button>
              )}
            </Stack>

            {mode === "haru" ? (
              <Typography variant="body2" color="text.secondary">
                音声はローカル GPU
                で処理します。初回はモデルの準備に時間がかかります。{" "}
                <Link component={RouterLink} to="/models">
                  モデル管理
                </Link>
              </Typography>
            ) : (
              <Typography variant="body2" color="text.secondary">
                通話音声は OpenAI
                に送信され、通話時間に応じて利用料が発生します。
              </Typography>
            )}
            <TextField
              label={mode === "haru" ? "話し方・場面" : "会話の指示"}
              value={instructions[mode]}
              onChange={(event) =>
                setInstructions({ ...instructions, [mode]: event.target.value })
              }
              disabled={busy}
              multiline
              minRows={2}
              maxRows={4}
              slotProps={{ htmlInput: { maxLength: 2000 } }}
              helperText={
                mode === "haru"
                  ? "話し方や会話の場面を設定します。"
                  : "応答する言語や役割、話し方を指定できます。"
              }
            />
            {mode === "haru" ? (
              <>
                <FormControlLabel
                  control={
                    <Switch
                      checked={speakFirst}
                      onChange={(_, checked) => setSpeakFirst(checked)}
                    />
                  }
                  disabled={busy}
                  label="Haru から先に話す"
                />
                <HaruReference
                  value={reference}
                  onChange={setReference}
                  recording={recording}
                  busy={busy}
                />
              </>
            ) : (
              <TextField
                select
                label="声"
                value={voice}
                onChange={(event) => setVoice(event.target.value)}
                disabled={busy}
                sx={{ maxWidth: 240 }}
              >
                {["marin", "cedar", "alloy", "coral"].map((name) => (
                  <MenuItem key={name} value={name}>
                    {name}
                  </MenuItem>
                ))}
              </TextField>
            )}
            {call.error && <Alert severity="error">{call.error}</Alert>}
          </Stack>
        </Paper>

        <Paper
          component="section"
          variant="outlined"
          aria-labelledby="transcript-heading"
          sx={{
            p: { xs: 1.5, sm: 2 },
            maxHeight: { md: "calc(100dvh - 112px)" },
            overflowY: { md: "auto" },
          }}
        >
          <Typography
            id="transcript-heading"
            component="h2"
            variant="h2"
            sx={{ mb: 1.5 }}
          >
            文字起こし
          </Typography>
          <Box
            sx={{
              display: "grid",
              gap: 1.5,
              gridTemplateColumns:
                mode === "openai" ? { xs: "1fr", sm: "1fr 1fr" } : "1fr",
            }}
          >
            {mode === "openai" && (
              <Transcript
                title="あなた"
                text={call.transcript.user}
                placeholder="話すと文字起こしが表示されます。"
              />
            )}
            <Transcript
              title={providerLabel}
              text={call.transcript.model}
              placeholder="モデルが話すとここに表示されます。"
            />
          </Box>
        </Paper>
      </Box>
    </Stack>
  );
}
