import CloudUploadRounded from "@mui/icons-material/CloudUploadRounded";
import MicRounded from "@mui/icons-material/MicRounded";
import StopRounded from "@mui/icons-material/StopRounded";
import {
  Alert,
  Box,
  Button,
  LinearProgress,
  Link,
  Paper,
  Slider,
  Stack,
  Tab,
  Tabs,
  Typography,
} from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { AudioWaveform } from "../../components/audio-waveform";
import { useLiveAudio } from "../../hooks/use-live-audio";
import { useObjectUrl } from "../../hooks/use-object-url";
import { type Analysis, activitySocket, analyzeAudio } from "./api";
import { timeLabel, Waveform } from "./waveform";

function Threshold({
  value,
  onChange,
  disabled,
  id,
}: {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  id: string;
}) {
  return (
    <Stack spacing={0.25} sx={{ width: "100%", maxWidth: 300 }}>
      <Typography id={id} variant="body2" color="text.secondary">
        発話のしきい値 {value.toFixed(2)}
      </Typography>
      <Slider
        aria-labelledby={id}
        value={value}
        min={0.1}
        max={0.9}
        step={0.01}
        size="small"
        disabled={disabled}
        onChange={(_, next) => {
          if (typeof next === "number") onChange(next);
        }}
      />
    </Stack>
  );
}

function FilePanel() {
  const [file, setFile] = useState<File | null>(null);
  const [threshold, setThreshold] = useState(0.5);
  const [result, setResult] = useState<Analysis | null>(null);
  const [position, setPosition] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const url = useObjectUrl(file);

  useEffect(() => () => request.current?.abort(), []);

  async function run(value: File) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setResult(null);
    setError("");
    setBusy(true);
    try {
      const next = await analyzeAudio(value, threshold, controller.signal);
      if (!controller.signal.aborted) setResult(next);
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(
          cause instanceof Error
            ? cause.message
            : "音声を解析できませんでした。",
        );
      }
    } finally {
      if (request.current === controller && !controller.signal.aborted) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <Stack spacing={1.5}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1}
        sx={{ alignItems: { xs: "stretch", sm: "center" } }}
      >
        <Button
          variant="contained"
          startIcon={<CloudUploadRounded />}
          onClick={() => input.current?.click()}
          sx={{ flexShrink: 0 }}
        >
          音声ファイルを選ぶ
        </Button>
        <input
          ref={input}
          type="file"
          hidden
          accept="audio/*,.wav,.mp3,.m4a,.ogg,.flac,.webm,.opus,.aac"
          onChange={(event) => {
            const selected = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (!selected) return;
            setFile(selected);
            setPosition(0);
            void run(selected);
          }}
        />
        {file && (
          <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
            {file.name}
          </Typography>
        )}
      </Stack>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={2}
        sx={{ alignItems: { sm: "center" } }}
      >
        <Threshold
          id="vad-file-threshold"
          value={threshold}
          onChange={setThreshold}
          disabled={busy}
        />
        {file && (
          <Button
            variant="outlined"
            onClick={() => void run(file)}
            disabled={busy}
          >
            再解析
          </Button>
        )}
      </Stack>
      {busy && <LinearProgress aria-label="音声ファイルを解析中" />}
      {error && <Alert severity="error">{error}</Alert>}
      {result && url && (
        <Stack spacing={2}>
          <Box sx={{ pt: 0.5 }}>
            <Waveform analysis={result} position={position} />
          </Box>
          <Typography variant="body2" color="text.secondary">
            {result.segments.length
              ? `青い部分が発話区間です。${result.segments.length} 区間を検出しました。`
              : "発話区間は検出されませんでした。"}
          </Typography>
          {/* The waveform and segment list show the detection results for the selected audio. */}
          {/* biome-ignore lint/a11y/useMediaCaption: This player plays the user-selected audio. */}
          <audio
            key={url}
            ref={audio}
            src={url}
            controls
            preload="metadata"
            aria-label="選択した音声の再生"
            style={{ width: "100%" }}
            onTimeUpdate={(event) =>
              setPosition(event.currentTarget.currentTime)
            }
          />
          {result.segments.length > 0 && (
            <Stack
              direction="row"
              aria-label="発話区間"
              sx={{
                flexWrap: "wrap",
                gap: 0.75,
                maxHeight: { md: 104 },
                overflowY: { md: "auto" },
              }}
            >
              {result.segments.map(({ start, end }) => (
                <Button
                  key={start}
                  size="small"
                  variant="outlined"
                  onClick={() => {
                    if (audio.current) audio.current.currentTime = start;
                    setPosition(start);
                  }}
                >
                  {timeLabel(start)} – {timeLabel(end)}
                </Button>
              ))}
            </Stack>
          )}
        </Stack>
      )}
    </Stack>
  );
}

function MicrophonePanel() {
  const [threshold, setThreshold] = useState(0.5);
  const live = useLiveAudio<{ probability: number; speaking: boolean }>(
    "VAD",
    "activity",
  );
  const speaking = live.result?.speaking;
  return (
    <Stack spacing={2.5}>
      <Box>
        {live.phase === "idle" ? (
          <Button
            variant="contained"
            startIcon={<MicRounded />}
            onClick={() => void live.start(() => activitySocket(threshold))}
          >
            マイクを開始
          </Button>
        ) : (
          <Button
            variant="outlined"
            startIcon={<StopRounded />}
            onClick={live.stop}
          >
            マイクを停止
          </Button>
        )}
      </Box>
      <Threshold
        id="vad-live-threshold"
        value={threshold}
        onChange={setThreshold}
        disabled={live.phase !== "idle"}
      />
      {live.error && <Alert severity="error">{live.error}</Alert>}
      {live.phase !== "idle" && (
        <AudioWaveform
          peaks={live.waveforms[0] ?? []}
          label="マイクの波形（直近 4 秒）"
          capacity={400}
        />
      )}
      {live.phase !== "idle" && (
        <Paper
          variant="outlined"
          sx={{
            p: { xs: 2, sm: 2.5 },
            bgcolor: speaking ? "primary.light" : "background.default",
          }}
        >
          <Stack spacing={1.25}>
            <Typography
              variant="h2"
              role="status"
              color={speaking ? "primary.dark" : "text.primary"}
            >
              {live.phase === "starting"
                ? "マイクに接続中…"
                : speaking === undefined
                  ? "音声を待っています…"
                  : speaking
                    ? "発話中"
                    : "非発話"}
            </Typography>
            {live.result && (
              <>
                <Typography variant="body2" color="text.secondary">
                  発話の確率 {Math.round(live.result.probability * 100)}%
                </Typography>
                <LinearProgress
                  aria-label="発話の確率"
                  variant="determinate"
                  value={100 * live.result.probability}
                />
              </>
            )}
          </Stack>
        </Paper>
      )}
    </Stack>
  );
}

export function VadPage() {
  const [mode, setMode] = useState<"file" | "microphone">("file");
  return (
    <Stack spacing={1.5}>
      <Stack spacing={0.5} sx={{ alignItems: "flex-start" }}>
        <Typography variant="h1">VAD</Typography>
        <Link
          href="https://github.com/snakers4/silero-vad/releases/tag/v6.3"
          target="_blank"
          rel="noreferrer"
          variant="body2"
          underline="hover"
        >
          Silero VAD v6.3
        </Link>
      </Stack>
      <Paper variant="outlined" sx={{ overflow: "hidden" }}>
        <Tabs
          value={mode}
          onChange={(_, next: "file" | "microphone") => setMode(next)}
          aria-label="入力方法"
          sx={{ px: 2, borderBottom: 1, borderColor: "divider" }}
        >
          <Tab
            id="vad-file-tab"
            aria-controls="vad-file-panel"
            value="file"
            label="音声ファイル"
          />
          <Tab
            id="vad-microphone-tab"
            aria-controls="vad-microphone-panel"
            value="microphone"
            label="マイク"
          />
        </Tabs>
        <Box
          id="vad-file-panel"
          role="tabpanel"
          aria-labelledby="vad-file-tab"
          hidden={mode !== "file"}
          sx={{ p: { xs: 2, sm: 2 } }}
        >
          <FilePanel />
        </Box>
        <Box
          id="vad-microphone-panel"
          role="tabpanel"
          aria-labelledby="vad-microphone-tab"
          hidden={mode !== "microphone"}
          sx={{ p: { xs: 2, sm: 2 } }}
        >
          {mode === "microphone" && <MicrophonePanel />}
        </Box>
      </Paper>
    </Stack>
  );
}
