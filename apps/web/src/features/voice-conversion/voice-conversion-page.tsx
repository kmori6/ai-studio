import AttachFileOutlinedIcon from "@mui/icons-material/AttachFileOutlined";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import MicOutlinedIcon from "@mui/icons-material/MicOutlined";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  LinearProgress,
  Link,
  MenuItem,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { useRef, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { useObjectUrl } from "../../hooks/use-object-url";
import type { AudioRole, Preset } from "./api";
import { useConversion } from "./use-conversion";

type Mode = "offline" | "streaming";

const status = {
  preparing: "音声とモデルを準備中",
  recording: "録音中",
  converting: "変換中",
  live: "マイクから変換中",
  finishing: "最後の音声を処理中",
};

export function VoiceConversionPage() {
  const [mode, setMode] = useState<Mode>("offline");
  const [presets, setPresets] = useState<Record<Mode, Preset>>({
    offline: "quality",
    streaming: "low_latency",
  });
  const [files, setFiles] = useState<Record<AudioRole, File | null>>({
    source: null,
    reference: null,
  });
  const [audible, setAudible] = useState(false);
  const [fileError, setFileError] = useState("");
  const job = useConversion();
  const outputUrl = useObjectUrl(job.output);
  const busy = job.phase !== null;
  const streaming = mode === "streaming";

  function setFile(role: AudioRole, file: File | null) {
    if (file && (!file.size || file.size > 32 * 1024 * 1024)) {
      setFileError("32 MB 以下の音声ファイルを選んでください。");
      return;
    }
    setFiles((current) => ({ ...current, [role]: file }));
    setFileError("");
    job.clearOutput();
  }

  function start(useMic: boolean) {
    if (!files.reference) return;
    setFileError("");
    if (streaming) {
      void job.stream(
        useMic ? null : files.source,
        files.reference,
        presets[mode],
        audible,
      );
    } else if (files.source) {
      void job.convert(files.source, files.reference, presets[mode]);
    }
  }

  return (
    <Stack spacing={1.5}>
      <Typography variant="h1">音声変換</Typography>
      <Stack direction="row" spacing={2}>
        <Link
          variant="caption"
          href="https://huggingface.co/ASLP-lab/MeanVC2"
          target="_blank"
          rel="noreferrer"
        >
          MeanVC2
        </Link>
        <Link variant="caption" component={RouterLink} to="/models">
          モデル管理
        </Link>
      </Stack>
      <Tabs
        value={mode}
        aria-label="音声変換のモード"
        onChange={(_, next: Mode) => {
          setMode(next);
          job.clearOutput();
          setFileError("");
        }}
      >
        <Tab
          id="vc-offline"
          aria-controls="vc-panel"
          value="offline"
          label="オフライン"
          disabled={busy}
        />
        <Tab
          id="vc-streaming"
          aria-controls="vc-panel"
          value="streaming"
          label="ストリーミング"
          disabled={busy}
        />
      </Tabs>
      <Stack
        id="vc-panel"
        role="tabpanel"
        aria-labelledby={`vc-${mode}`}
        spacing={1.5}
      >
        <Box
          sx={{
            display: "grid",
            gap: 1.5,
            gridTemplateColumns: { md: "repeat(2, minmax(0, 1fr))" },
          }}
        >
          <AudioInput
            label="参照音声"
            hint="変換先の声 · 1〜10秒"
            file={files.reference}
            onFile={(file) => setFile("reference", file)}
            busy={busy}
            recording={job.recording === "reference"}
            onRecord={() =>
              void job.record("reference", (file) => setFile("reference", file))
            }
            onStop={job.stop}
          />
          <AudioInput
            label="入力音声"
            hint={
              streaming
                ? "ファイル再生またはマイク · 最大60秒"
                : "変換する声 · 0.5〜60秒"
            }
            file={files.source}
            onFile={(file) => setFile("source", file)}
            busy={busy}
            recording={job.recording === "source"}
            onRecord={
              streaming
                ? undefined
                : () =>
                    void job.record("source", (file) => setFile("source", file))
            }
            onStop={job.stop}
          />
        </Box>
        <Stack
          direction="row"
          useFlexGap
          sx={{ gap: 1, flexWrap: "wrap", alignItems: "center" }}
        >
          <TextField
            label="プリセット"
            size="small"
            select
            disabled={busy}
            value={presets[mode]}
            onChange={(event) => {
              const value = event.target.value as Preset;
              setPresets((current) => ({ ...current, [mode]: value }));
            }}
            sx={{ minWidth: 170 }}
          >
            <MenuItem value="quality">品質優先（120 ms）</MenuItem>
            <MenuItem value="low_latency">低遅延（40 ms）</MenuItem>
          </TextField>
          {streaming && (
            <FormControlLabel
              control={
                <Checkbox
                  checked={audible}
                  disabled={busy}
                  onChange={(_, checked) => setAudible(checked)}
                />
              }
              label="変換音をモニター"
            />
          )}
          {job.phase === "live" ? (
            <Button variant="contained" onClick={job.stop}>
              マイクを停止
            </Button>
          ) : (
            <>
              <Button
                variant="contained"
                disabled={busy || !files.reference || !files.source}
                onClick={() => start(false)}
              >
                {streaming ? "ファイルを流して変換" : "変換する"}
              </Button>
              {streaming && (
                <Button
                  variant="outlined"
                  disabled={busy || !files.reference}
                  onClick={() => start(true)}
                >
                  マイクで変換
                </Button>
              )}
            </>
          )}
          {busy && job.phase !== "recording" && (
            <Button onClick={job.cancel}>キャンセル</Button>
          )}
        </Stack>
        {job.phase && (
          <Stack spacing={0.5} role="status">
            <Typography variant="caption">{status[job.phase]}</Typography>
            {job.phase !== "live" && job.phase !== "recording" && (
              <LinearProgress
                aria-label="変換の進捗"
                variant={job.progress > 0 ? "determinate" : "indeterminate"}
                value={job.progress * 100}
              />
            )}
          </Stack>
        )}
        {(fileError || job.error) && (
          <Alert severity="error">{fileError || job.error}</Alert>
        )}
        {outputUrl && job.output && (
          <Paper variant="outlined" sx={{ p: 1.5 }}>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={1}
              sx={{ alignItems: { sm: "center" } }}
            >
              <Typography variant="h2">変換結果</Typography>
              <Box
                component="audio"
                aria-label="変換結果を再生"
                controls
                src={outputUrl}
                sx={{ flexGrow: 1, maxWidth: "100%" }}
              />
              <Button
                href={outputUrl}
                download={job.output.name}
                startIcon={<DownloadRoundedIcon />}
              >
                WAV 保存
              </Button>
            </Stack>
          </Paper>
        )}
        <Typography variant="caption" color="text.secondary">
          本人が使用に同意した声を指定してください。公式の音質評価は中国語（普通話）です。
          {streaming &&
            audible &&
            " モニターにはヘッドホンを使用してください。"}
        </Typography>
      </Stack>
    </Stack>
  );
}

function AudioInput({
  label,
  hint,
  file,
  onFile,
  busy,
  recording,
  onRecord,
  onStop,
}: {
  label: string;
  hint: string;
  file: File | null;
  onFile: (file: File | null) => void;
  busy: boolean;
  recording: boolean;
  onRecord?: () => void;
  onStop: () => void;
}) {
  const url = useObjectUrl(file);
  const picker = useRef<HTMLInputElement>(null);
  return (
    <Paper variant="outlined" sx={{ p: 1.5, minWidth: 0 }}>
      <Stack spacing={0.75}>
        <Typography variant="h2">{label}</Typography>
        <Typography variant="caption" color="text.secondary">
          {hint}
        </Typography>
        <Stack direction="row" useFlexGap sx={{ gap: 0.5, flexWrap: "wrap" }}>
          <Button
            size="small"
            variant="outlined"
            startIcon={<AttachFileOutlinedIcon />}
            disabled={busy}
            onClick={() => picker.current?.click()}
          >
            ファイルを選ぶ
          </Button>
          <input
            ref={picker}
            hidden
            type="file"
            aria-label={`${label}ファイル`}
            accept="audio/*,.wav,.mp3,.m4a,.ogg,.flac,.webm"
            disabled={busy}
            onChange={(event) => {
              const input = event.currentTarget;
              const file = input.files?.[0];
              input.value = "";
              if (file) onFile(file);
            }}
          />
          {onRecord && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<MicOutlinedIcon />}
              disabled={busy && !recording}
              aria-label={recording ? `${label}の録音を停止` : `${label}を録音`}
              onClick={recording ? onStop : onRecord}
            >
              {recording ? "録音を停止" : "録音"}
            </Button>
          )}
          {file && (
            <Button size="small" disabled={busy} onClick={() => onFile(null)}>
              クリア
            </Button>
          )}
        </Stack>
        {file && (
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ overflowWrap: "anywhere" }}
          >
            {file.name}
          </Typography>
        )}
        {url && (
          <Box
            component="audio"
            aria-label={`${label}を再生`}
            controls
            preload="metadata"
            src={url}
            sx={{ width: "100%" }}
          />
        )}
      </Stack>
    </Paper>
  );
}
