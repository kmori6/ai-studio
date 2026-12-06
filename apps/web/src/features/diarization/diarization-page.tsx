import AudioFileOutlined from "@mui/icons-material/AudioFileOutlined";
import MicRounded from "@mui/icons-material/MicRounded";
import StopRounded from "@mui/icons-material/StopRounded";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  LinearProgress,
  Link,
  MenuItem,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { useLiveAudio } from "../../hooks/use-live-audio";
import { useObjectUrl } from "../../hooks/use-object-url";
import { recordFile } from "../../lib/audio-input";
import {
  type Analysis,
  analyzeAudio,
  diarizationSocket,
  type Latency,
  type LiveResult,
  latencyModes,
} from "./api";
import { SpeakerTimeline, speakerLabel } from "./speaker-timeline";

function OfflinePanel() {
  const input = useRef<HTMLInputElement>(null);
  const player = useRef<HTMLAudioElement>(null);
  const task = useRef<AbortController | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<Analysis | null>(null);
  const [position, setPosition] = useState(0);
  const [phase, setPhase] = useState<
    "idle" | "preparing" | "recording" | "analyzing"
  >("idle");
  const [stopRecording, setStopRecording] = useState<(() => void) | null>(null);
  const [error, setError] = useState("");
  const url = useObjectUrl(file);

  useEffect(() => () => task.current?.abort(), []);

  function selectFile(next: File) {
    setFile(next);
    setResult(null);
    setPosition(0);
    setError("");
  }

  async function run(operation: (signal: AbortSignal) => Promise<void>) {
    if (task.current) return;
    const request = new AbortController();
    task.current = request;
    setError("");
    try {
      await operation(request.signal);
    } catch (cause) {
      if (!request.signal.aborted)
        setError(
          cause instanceof Error
            ? cause.message
            : "音声を処理できませんでした。",
        );
    } finally {
      if (!request.signal.aborted) {
        task.current = null;
        setStopRecording(null);
        setPhase("idle");
      }
    }
  }

  function record() {
    void run(async (signal) => {
      setPhase("preparing");
      const captured = await recordFile(signal, (stop) => {
        setStopRecording(() => stop);
        setPhase("recording");
      });
      if (!signal.aborted) selectFile(captured);
    });
  }

  function analyze() {
    if (!file) return;
    void run(async (signal) => {
      setPhase("analyzing");
      const parsed = await analyzeAudio(file, signal);
      if (!signal.aborted) setResult(parsed);
    });
  }

  function seek(seconds: number) {
    if (!player.current) return;
    player.current.currentTime = seconds;
    setPosition(seconds);
    void player.current
      .play()
      .catch(() => setError("音声を再生できませんでした。"));
  }

  const idle = phase === "idle";
  const speakerCount =
    result && new Set(result.segments.map(({ speaker }) => speaker)).size;

  return (
    <Stack spacing={1.25}>
      <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 1 }}>
        <Button
          variant="outlined"
          startIcon={<AudioFileOutlined />}
          disabled={!idle}
          onClick={() => input.current?.click()}
        >
          音声ファイルを選ぶ
        </Button>
        <input
          ref={input}
          aria-label="ダイアライゼーションの入力音声"
          type="file"
          accept="audio/*,.wav,.mp3,.m4a,.ogg,.flac,.webm"
          hidden
          onChange={(event) => {
            const picked = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (picked) selectFile(picked);
          }}
        />
        {phase === "recording" ? (
          <Button
            variant="outlined"
            startIcon={<StopRounded />}
            onClick={() => stopRecording?.()}
          >
            録音を停止
          </Button>
        ) : (
          <Button
            variant="outlined"
            startIcon={<MicRounded />}
            disabled={!idle}
            onClick={record}
          >
            録音する
          </Button>
        )}
        <Button variant="contained" disabled={!file || !idle} onClick={analyze}>
          解析する
        </Button>
      </Stack>
      {file ? (
        <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
          {file.name}
        </Typography>
      ) : (
        <Typography variant="body2" color="text.secondary">
          32 MB・10 分以内の音声を選ぶか、マイクで録音してください。
        </Typography>
      )}
      {phase === "preparing" && (
        <Typography role="status">マイクを準備しています。</Typography>
      )}
      {phase === "recording" && <Typography role="status">録音中</Typography>}
      {phase === "analyzing" && (
        <Stack spacing={0.5} role="status">
          <Typography variant="body2">
            ローカルモデルを準備して解析中
          </Typography>
          <LinearProgress aria-label="音声を解析中" />
        </Stack>
      )}
      {error && <Alert severity="error">{error}</Alert>}
      {url && (
        // biome-ignore lint/a11y/useMediaCaption: Plays the audio selected or recorded by the user.
        <audio
          ref={player}
          key={url}
          src={url}
          controls
          preload="metadata"
          aria-label="音声を再生"
          style={{ width: "100%" }}
          onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
        />
      )}
      {result && (
        <>
          <Typography variant="h2">
            {speakerCount
              ? `${speakerCount} 人の話者 · ${result.segments.length} 区間`
              : "発話区間は検出されませんでした。"}
          </Typography>
          <SpeakerTimeline
            peaks={result.waveform}
            segments={result.segments}
            start={0}
            end={result.duration}
            position={position}
            onSeek={seek}
          />
        </>
      )}
    </Stack>
  );
}

function LivePanel() {
  const [latency, setLatency] = useState<Latency>("low");
  const live = useLiveAudio<LiveResult>(
    "話者ダイアライゼーション",
    "diarization",
    180_000,
  );
  const idle = live.phase === "idle";
  const end = Math.max(live.elapsed, 0.01);
  const until = live.result?.until ?? 0;
  const active =
    live.result?.segments
      .filter(({ end }) => end >= until - 0.005)
      .map(({ speaker }) => speakerLabel(speaker)) ?? [];

  return (
    <Stack spacing={1.5}>
      <Stack
        direction="row"
        useFlexGap
        sx={{ gap: 1, flexWrap: "wrap", alignItems: "flex-start" }}
      >
        {idle ? (
          <Button
            variant="contained"
            startIcon={<MicRounded />}
            onClick={() => void live.start(() => diarizationSocket(latency))}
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
        <TextField
          select
          disabled={!idle}
          size="small"
          label="入力バッファ"
          value={latency}
          sx={{ minWidth: "11rem" }}
          onChange={(event) => {
            const mode = latencyModes.find(
              ({ value }) => value === event.target.value,
            );
            if (mode) setLatency(mode.value);
          }}
        >
          {latencyModes.map(({ value, label }) => (
            <MenuItem value={value} key={value}>
              {label}
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      {live.error && <Alert severity="error">{live.error}</Alert>}
      {idle ? (
        <Typography variant="body2" color="text.secondary">
          バッファを短くすると、少ない音声を待って判定します。
        </Typography>
      ) : (
        <>
          <Typography variant="h2" role="status">
            {live.phase === "starting"
              ? "マイクとローカルモデルを準備しています。"
              : !live.result
                ? "判定に必要な音声を待っています。"
                : active.length
                  ? `${active.join("・")} が発話中`
                  : "発話なし"}
          </Typography>
          <SpeakerTimeline
            peaks={live.waveforms[0] ?? []}
            segments={live.result?.segments ?? []}
            start={Math.max(0, end - 4)}
            end={end}
            capacity={Math.min(400, Math.max(1, Math.round(end * 100)))}
          />
        </>
      )}
    </Stack>
  );
}

export function DiarizationPage() {
  const [mode, setMode] = useState<"offline" | "live">("offline");

  return (
    <Stack spacing={1.5}>
      <Box>
        <Typography variant="h1">話者ダイアライゼーション</Typography>
        <Link
          href="https://huggingface.co/nvidia/Nemotron-3-Diarization"
          target="_blank"
          rel="noreferrer"
          underline="hover"
          variant="body2"
        >
          Nemotron 3 Diarization
        </Link>
      </Box>
      <Tabs
        value={mode}
        onChange={(_, next: "offline" | "live") => setMode(next)}
        aria-label="解析モード"
      >
        <Tab
          value="offline"
          label="オフライン"
          id="diarization-offline"
          aria-controls="diarization-panel"
        />
        <Tab
          value="live"
          label="リアルタイム"
          id="diarization-live"
          aria-controls="diarization-panel"
        />
      </Tabs>
      <Card
        id="diarization-panel"
        role="tabpanel"
        aria-labelledby={`diarization-${mode}`}
      >
        <CardContent>
          {mode === "offline" ? <OfflinePanel /> : <LivePanel />}
        </CardContent>
      </Card>
    </Stack>
  );
}
