import AudioFileOutlinedIcon from "@mui/icons-material/AudioFileOutlined";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import GraphicEqRoundedIcon from "@mui/icons-material/GraphicEqRounded";
import MemoryRoundedIcon from "@mui/icons-material/MemoryRounded";
import MicRoundedIcon from "@mui/icons-material/MicRounded";
import StopRoundedIcon from "@mui/icons-material/StopRounded";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  LinearProgress,
  Link,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Typography,
} from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { cloudDefaults } from "./cloud";
import { CloudSettingsPanel } from "./cloud-settings-panel";
import { defaultSettings, type Mode, modelUrl } from "./settings";
import { SettingsPanel } from "./settings-panel";
import { useAsr } from "./use-asr";

export function AsrPage() {
  const [mode, setMode] = useState<Mode>("streaming");
  const [settings, setSettings] = useState(defaultSettings);
  const [provider, setProvider] = useState<"local" | "cloud">("local");
  const [cloudSettings, setCloudSettings] = useState(cloudDefaults);
  const isCloud = provider === "cloud";
  const asr = useAsr(settings, isCloud ? cloudSettings : null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string>();
  const [copyMessage, setCopyMessage] = useState("");
  const busy = asr.phase !== "idle";
  const offline = mode === "offline";
  const cloudModel = offline ? "gpt-transcribe" : "gpt-live-transcribe";
  const recording = asr.phase === "recording" || asr.phase === "listening";
  const resultText = asr.result.text;
  const status = {
    idle: asr.completed ? "認識完了" : "",
    loading: isCloud
      ? "音声と OpenAI への接続を準備中"
      : "音声とローカルモデルを準備中",
    recording: "録音中。停止すると試聴できます。",
    listening: "マイクから認識中",
    streaming: "ファイルを音声の時間に合わせて認識中",
    finishing: "残りの音声を認識中",
  }[asr.phase];

  useEffect(() => {
    if (!asr.file) {
      setPreview(undefined);
      return;
    }
    const url = URL.createObjectURL(asr.file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [asr.file]);

  const [settingsOpen, setSettingsOpen] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(resultText);
      setCopyMessage("コピーしました");
    } catch {
      setCopyMessage(
        "コピーできませんでした。文字を選択してコピーしてください。",
      );
    }
  }

  return (
    <Stack spacing={1.5}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1.5}
        sx={{ alignItems: { sm: "center" }, justifyContent: "space-between" }}
      >
        <Stack spacing={0.75}>
          <Typography variant="h1">音声認識</Typography>
          <Link
            href={
              isCloud
                ? `https://developers.openai.com/api/docs/models/${cloudModel}`
                : modelUrl
            }
            target="_blank"
            rel="noreferrer"
            variant="body2"
            underline="hover"
            sx={{ width: "fit-content" }}
          >
            {isCloud ? cloudModel : "NVIDIA Nemotron 3.5 ASR · 0.6B"}
          </Link>
        </Stack>
        <Stack
          direction="row"
          spacing={1.5}
          sx={{ alignItems: "center", flexWrap: "wrap" }}
        >
          {!isCloud && (
            <Stack
              direction="row"
              spacing={0.75}
              sx={{ alignItems: "center", color: "text.secondary" }}
            >
              <MemoryRoundedIcon fontSize="small" />
              <Typography variant="body2">
                {asr.runtime?.loaded
                  ? `ローカル GPU · ${asr.runtime.device}`
                  : asr.runtime
                    ? "モデル未ロード"
                    : "API に未接続"}
              </Typography>
            </Stack>
          )}
          <Button
            size="small"
            variant="outlined"
            onClick={() => setSettingsOpen(true)}
            disabled={busy}
          >
            認識設定
          </Button>
          {!isCloud && (
            <Button
              size="small"
              variant="outlined"
              onClick={() => void asr.release()}
              disabled={
                busy ||
                asr.releasing ||
                !asr.runtime?.loaded ||
                asr.runtime.busy
              }
            >
              GPU を解放
            </Button>
          )}
        </Stack>
      </Stack>

      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1.5}
        sx={{ borderBottom: 1, borderColor: "divider" }}
      >
        <Tabs
          value={provider}
          aria-label="認識の実行先"
          onChange={(_, next: "local" | "cloud") => {
            setProvider(next);
            asr.clearResult();
            setCopyMessage("");
          }}
        >
          <Tab
            label="ローカル"
            value="local"
            disabled={busy || asr.releasing}
          />
          <Tab
            label="クラウド"
            value="cloud"
            disabled={busy || asr.releasing}
          />
        </Tabs>
        <Tabs
          value={mode}
          onChange={(_event, value: Mode) => setMode(value)}
          aria-label="認識方式"
          variant="scrollable"
          scrollButtons={false}
        >
          <Tab
            label="ストリーミング"
            id="tab-streaming"
            aria-controls="asr-panel"
            value="streaming"
            disabled={busy}
          />
          <Tab
            label={isCloud ? "一括" : "オフライン"}
            id="tab-offline"
            aria-controls="asr-panel"
            value="offline"
            disabled={busy}
          />
        </Tabs>
      </Stack>
      {asr.error && <Alert severity="error">{asr.error}</Alert>}
      <Box
        role="tabpanel"
        id="asr-panel"
        aria-labelledby={`tab-${mode}`}
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            md: "minmax(0, 0.9fr) minmax(0, 1.1fr)",
          },
          gridTemplateAreas: {
            xs: '"input" "result"',
            md: '"input result"',
          },
          gap: 1.5,
          alignItems: "start",
        }}
      >
        <Card sx={{ gridArea: "input" }}>
          <CardContent sx={{ p: 2.5 }}>
            <Stack spacing={2}>
              <Typography variant="h2">音声入力</Typography>
              <Typography variant="body2" color="text.secondary">
                {offline
                  ? "録音済みの音声全体を一括で認識します。"
                  : "話しながら、またはファイルを順に送りながら、途中結果を確認できます。"}
              </Typography>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                {recording ? (
                  <Button
                    variant="contained"
                    color="error"
                    startIcon={<StopRoundedIcon />}
                    onClick={asr.stop}
                  >
                    {offline ? "録音を停止" : "停止して確定"}
                  </Button>
                ) : (
                  <Button
                    variant="contained"
                    startIcon={<MicRoundedIcon />}
                    disabled={busy || asr.releasing}
                    onClick={() => {
                      setCopyMessage("");
                      asr.startMicrophone(mode);
                    }}
                  >
                    {offline ? "録音する" : "マイクで開始"}
                  </Button>
                )}
                <Button
                  variant="outlined"
                  startIcon={<AudioFileOutlinedIcon />}
                  disabled={busy}
                  onClick={() => fileInput.current?.click()}
                >
                  音声ファイルを選ぶ
                </Button>
                <input
                  ref={fileInput}
                  hidden
                  type="file"
                  aria-label="音声ファイル"
                  accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac,.webm"
                  onChange={(event) => {
                    asr.selectFile(event.target.files?.[0] ?? null);
                    event.target.value = "";
                  }}
                />
              </Stack>
              {asr.file && (
                <Stack
                  spacing={1}
                  sx={{
                    bgcolor: "background.default",
                    p: 1.5,
                    borderRadius: 1,
                  }}
                >
                  <Stack
                    direction="row"
                    spacing={1}
                    sx={{
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <Typography
                      variant="body2"
                      sx={{ overflowWrap: "anywhere" }}
                    >
                      {asr.file.name}
                    </Typography>
                    <Button
                      size="small"
                      disabled={busy}
                      onClick={() => asr.selectFile(null)}
                    >
                      取り外す
                    </Button>
                  </Stack>
                  {preview && (
                    // biome-ignore lint/a11y/useMediaCaption: User-provided audio is previewed before its transcript exists.
                    <audio
                      controls
                      aria-label="入力音声の試聴"
                      src={preview}
                      style={{ width: "100%" }}
                    />
                  )}
                  <Button
                    variant="contained"
                    disabled={busy || asr.releasing}
                    onClick={() => {
                      setCopyMessage("");
                      asr.runFile(mode);
                    }}
                  >
                    {offline ? "文字起こしする" : "ファイルをストリーミング"}
                  </Button>
                </Stack>
              )}
              {busy && (
                <Stack spacing={1}>
                  <Typography
                    role="status"
                    variant="body2"
                    color="text.secondary"
                  >
                    {status}
                  </Typography>
                  {asr.phase !== "listening" && asr.phase !== "recording" && (
                    <LinearProgress
                      aria-label="認識の進捗"
                      variant={
                        asr.phase === "streaming"
                          ? "determinate"
                          : "indeterminate"
                      }
                      value={asr.progress * 100}
                    />
                  )}
                  {(asr.phase === "streaming" ||
                    asr.phase === "loading" ||
                    asr.phase === "finishing") && (
                    <Button
                      onClick={asr.cancel}
                      size="small"
                      sx={{ alignSelf: "flex-start" }}
                    >
                      中止
                    </Button>
                  )}
                </Stack>
              )}
              <Typography variant="caption" color="text.secondary">
                {isCloud
                  ? `入力音声を OpenAI に送信します。ファイルは ${offline ? "25" : "50"} MB まで。`
                  : `ファイルは 50 MB まで${offline ? "、一括認識は 5 分まで" : ""}。`}
              </Typography>
            </Stack>
          </CardContent>
        </Card>
        <Card
          sx={{
            gridArea: "result",
            maxHeight: { md: "calc(100dvh - 175px)" },
            overflowY: { md: "auto" },
          }}
        >
          <CardContent sx={{ p: 2.5 }}>
            <Stack spacing={2}>
              <Stack
                direction="row"
                spacing={1}
                sx={{ alignItems: "center", justifyContent: "space-between" }}
              >
                <Typography variant="h2">文字起こし</Typography>
                <Button
                  startIcon={<ContentCopyRoundedIcon />}
                  disabled={!resultText}
                  onClick={() => void copy()}
                  size="small"
                >
                  コピー
                </Button>
              </Stack>
              <Divider />
              {resultText || asr.partial ? (
                <Box
                  sx={{
                    minHeight: 90,
                    maxHeight: { md: "37dvh" },
                    overflowY: { md: "auto" },
                    whiteSpace: "pre-wrap",
                    overflowWrap: "anywhere",
                    lineHeight: 1.9,
                  }}
                >
                  {resultText && (
                    <Typography
                      component="div"
                      data-transcript="final"
                      sx={{ lineHeight: "inherit" }}
                    >
                      {resultText}
                    </Typography>
                  )}
                  {asr.partial && (
                    <Typography
                      component="div"
                      data-transcript="partial"
                      color="text.secondary"
                      sx={{ lineHeight: "inherit" }}
                    >
                      {asr.partial}
                    </Typography>
                  )}
                </Box>
              ) : (
                <Stack
                  sx={{
                    minHeight: { xs: 112, lg: 190 },
                    alignItems: "center",
                    justifyContent: "center",
                    textAlign: "center",
                    color: "text.secondary",
                  }}
                  spacing={1.25}
                >
                  <GraphicEqRoundedIcon color="primary" sx={{ fontSize: 32 }} />
                  <Typography variant="body2">
                    {asr.completed
                      ? "認識できる発話がありませんでした。"
                      : busy
                        ? "認識結果を待っています"
                        : "音声を入力すると、ここに文字起こしが表示されます。"}
                  </Typography>
                </Stack>
              )}
              {copyMessage && (
                <Typography
                  role="status"
                  variant="caption"
                  color="text.secondary"
                >
                  {copyMessage}
                </Typography>
              )}
              {asr.completed && (
                <Typography
                  role="status"
                  variant="caption"
                  color="text.secondary"
                >
                  {[
                    status,
                    asr.result.language,
                    asr.result.duration !== undefined
                      ? `${asr.result.duration.toFixed(1)} 秒`
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Typography>
              )}
              {asr.result.words.length > 0 && (
                <Stack spacing={1}>
                  <Typography variant="h2">タイムスタンプ</Typography>
                  <TableContainer
                    sx={{
                      maxHeight: 240,
                      border: 1,
                      borderColor: "divider",
                      borderRadius: 1,
                    }}
                  >
                    <Table
                      stickyHeader
                      size="small"
                      aria-label="認識した文字や単語のタイムスタンプ"
                    >
                      <TableHead>
                        <TableRow>
                          <TableCell>文字・単語</TableCell>
                          <TableCell align="right">開始（秒）</TableCell>
                          <TableCell align="right">終了（秒）</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {asr.result.words.map((word) => (
                          <TableRow
                            key={`${word.start}-${word.end}-${word.word}`}
                          >
                            <TableCell>{word.word}</TableCell>
                            <TableCell align="right">
                              {word.start.toFixed(2)}
                            </TableCell>
                            <TableCell align="right">
                              {word.end.toFixed(2)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Stack>
              )}
            </Stack>
          </CardContent>
        </Card>
      </Box>
      <Dialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>認識設定</DialogTitle>
        <DialogContent dividers>
          {isCloud ? (
            <CloudSettingsPanel
              settings={cloudSettings}
              onChange={setCloudSettings}
              streaming={!offline}
            />
          ) : (
            <SettingsPanel
              mode={mode}
              settings={settings}
              disabled={busy}
              onChange={setSettings}
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSettingsOpen(false)}>閉じる</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
