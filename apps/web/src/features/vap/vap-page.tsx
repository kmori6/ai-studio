import {
  Alert,
  Box,
  Button,
  FormControl,
  InputLabel,
  LinearProgress,
  Link,
  MenuItem,
  Paper,
  Select,
  Slider,
  Stack,
  Tab,
  Tabs,
  Typography,
} from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { AudioWaveform } from "../../components/audio-waveform";
import { useLiveAudio, type WaveformPeaks } from "../../hooks/use-live-audio";
import { useObjectUrl } from "../../hooks/use-object-url";
import { captureMicrophone, stopTracks } from "../../lib/microphone";
import {
  type Analysis,
  analyzeAudio,
  type Projection,
  projectionSocket,
} from "./api";
import { ProjectionReadout } from "./projection-readout";

function Channels({
  waveforms,
  position,
}: {
  waveforms: readonly WaveformPeaks[];
  position?: number;
}) {
  return (
    <Stack spacing={0.75}>
      {[0, 1].map((index) => {
        const channel = `話者 ${index + 1}`;
        return (
          <Stack key={channel} spacing={0.25}>
            <Typography variant="body2">{channel}</Typography>
            <AudioWaveform
              peaks={waveforms[index] ?? []}
              label={`${channel}の波形`}
              secondary={index === 1}
              capacity={position === undefined ? 400 : undefined}
              position={position}
            />
          </Stack>
        );
      })}
    </Stack>
  );
}

function FilePanel() {
  const input = useRef<HTMLInputElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const request = useRef<AbortController | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<Analysis | null>(null);
  const [position, setPosition] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const url = useObjectUrl(file);
  useEffect(() => () => request.current?.abort(), []);

  async function analyze(selected: File) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setFile(selected);
    setResult(null);
    setPosition(0);
    setError("");
    setBusy(true);
    try {
      const analysis = await analyzeAudio(selected, controller.signal);
      if (!controller.signal.aborted) setResult(analysis);
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(
          cause instanceof Error
            ? cause.message
            : "音声を解析できませんでした。",
        );
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  const frame =
    result?.frames[Math.max(0, Math.ceil(position * 10 - 1e-8) - 1)];
  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">
        二人の音声が左右に分かれたステレオファイルを選んでください。
        モノラルの場合は話者 1 に割り当てます。32 MB 以下、2 分以内です。
      </Typography>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1}
        sx={{ alignItems: { sm: "center" } }}
      >
        <Button
          variant="contained"
          onClick={() => input.current?.click()}
          sx={{ flexShrink: 0 }}
        >
          音声ファイルを選ぶ
        </Button>
        <input
          ref={input}
          type="file"
          accept="audio/*,.wav,.mp3,.m4a,.ogg,.flac,.webm,.opus,.aac"
          hidden
          onChange={(event) => {
            const selected = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (selected) void analyze(selected);
          }}
        />
        {file && (
          <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
            {file.name}
          </Typography>
        )}
      </Stack>
      {busy && (
        <Stack spacing={0.5}>
          <Typography variant="body2">音声を解析中…</Typography>
          <LinearProgress aria-label="音声を解析中" />
        </Stack>
      )}
      {error && (
        <Alert
          severity="error"
          action={
            file && (
              <Button color="inherit" onClick={() => void analyze(file)}>
                再試行
              </Button>
            )
          }
        >
          {error}
        </Alert>
      )}
      {result && url && frame && (
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { md: "minmax(0, 0.85fr) minmax(0, 1.2fr)" },
            alignItems: "start",
            gap: { xs: 1.5, md: 2 },
          }}
        >
          <Stack spacing={1}>
            <Channels
              waveforms={result.waveforms}
              position={position / result.duration}
            />
            {/* biome-ignore lint/a11y/useMediaCaption: This player plays the user-selected audio. */}
            <audio
              ref={audio}
              src={url}
              controls
              preload="metadata"
              aria-label="選択した音声の再生"
              style={{ width: "100%" }}
              onTimeUpdate={(event) =>
                setPosition(
                  Math.min(event.currentTarget.currentTime, result.duration),
                )
              }
            />
            <Stack spacing={0.25}>
              <Typography variant="body2" id="vap-position">
                ファイル内の位置
              </Typography>
              <Slider
                min={0}
                max={result.duration}
                step={0.01}
                value={position}
                valueLabelDisplay="auto"
                valueLabelFormat={(value) => `${value.toFixed(2)} 秒`}
                aria-labelledby="vap-position"
                onChange={(_, next) => {
                  if (typeof next !== "number") return;
                  if (audio.current) audio.current.currentTime = next;
                  setPosition(next);
                }}
              />
            </Stack>
          </Stack>
          <ProjectionReadout frame={frame} />
        </Box>
      )}
    </Stack>
  );
}

function MicrophonePanel() {
  const live = useLiveAudio<Projection>("VAP", "projection");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [primary, setPrimary] = useState("");
  const [secondary, setSecondary] = useState("");
  const [deviceError, setDeviceError] = useState("");
  const [loadingDevices, setLoadingDevices] = useState(false);
  const idle = live.phase === "idle";

  async function listDevices() {
    setDeviceError("");
    setLoadingDevices(true);
    let stream: MediaStream | undefined;
    try {
      stream = await captureMicrophone();
      const inputs = (await navigator.mediaDevices.enumerateDevices()).filter(
        (device) =>
          device.kind === "audioinput" &&
          device.deviceId &&
          device.deviceId !== "default",
      );
      const first = inputs.find(
        (input) =>
          input.deviceId ===
          stream?.getAudioTracks()[0]?.getSettings().deviceId,
      );
      setDevices(inputs);
      setPrimary(
        inputs.some((input) => input.deviceId === primary)
          ? primary
          : (first?.deviceId ?? inputs[0]?.deviceId ?? ""),
      );
      if (!inputs.some((input) => input.deviceId === secondary))
        setSecondary("");
    } catch (cause) {
      setDeviceError(
        cause instanceof Error
          ? cause.message
          : "マイク一覧を取得できませんでした。",
      );
    } finally {
      stopTracks(stream);
      setLoadingDevices(false);
    }
  }

  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">
        マイク 1
        台で試せます。二人で試す場合は、それぞれ別のマイクを選んでください。
        マイクが未選択の話者 2 は無音として入力します。
      </Typography>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
        {idle ? (
          <Button
            variant="contained"
            disabled={loadingDevices}
            onClick={() =>
              void live.start(projectionSocket, {
                primary,
                secondary,
                stereo: true,
              })
            }
          >
            マイクを開始
          </Button>
        ) : (
          <Button variant="outlined" onClick={live.stop}>
            マイクを停止
          </Button>
        )}
        <Button
          variant="outlined"
          disabled={!idle || loadingDevices}
          onClick={() => void listDevices()}
        >
          {loadingDevices ? "マイクを確認中…" : "入力マイクを選ぶ"}
        </Button>
      </Stack>
      {devices.length > 0 && (
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
          <FormControl
            fullWidth
            size="small"
            disabled={!idle || loadingDevices}
          >
            <InputLabel id="vap-mic-1">話者 1 のマイク</InputLabel>
            <Select
              labelId="vap-mic-1"
              label="話者 1 のマイク"
              value={primary}
              onChange={({ target }) => {
                setPrimary(target.value);
                if (target.value === secondary) setSecondary("");
              }}
            >
              {devices.map(({ deviceId, label }, index) => (
                <MenuItem value={deviceId} key={deviceId}>
                  {label || `マイク ${index + 1}`}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl
            fullWidth
            size="small"
            disabled={!idle || loadingDevices}
          >
            <InputLabel id="vap-mic-2">話者 2 のマイク</InputLabel>
            <Select
              labelId="vap-mic-2"
              label="話者 2 のマイク"
              value={secondary}
              onChange={({ target }) => setSecondary(target.value)}
            >
              <MenuItem value="">無音</MenuItem>
              {devices.map(({ deviceId, label }, index) => (
                <MenuItem
                  value={deviceId}
                  key={deviceId}
                  disabled={deviceId === primary}
                >
                  {label || `マイク ${index + 1}`}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Stack>
      )}
      {(live.error || deviceError) && (
        <Alert severity="error">{live.error || deviceError}</Alert>
      )}
      {!idle && (
        <Stack spacing={1.5}>
          <Typography role="status" variant="body2">
            {live.phase === "starting"
              ? "マイクに接続中…"
              : "マイク入力中（直近 4 秒）"}
          </Typography>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { md: "minmax(0, 0.85fr) minmax(0, 1.2fr)" },
              alignItems: "start",
              gap: { xs: 1.5, md: 2 },
            }}
          >
            <Channels waveforms={live.waveforms} />
            {live.result ? (
              <ProjectionReadout frame={live.result} />
            ) : (
              <LinearProgress aria-label="VAP の予測を待機中" />
            )}
          </Box>
        </Stack>
      )}
    </Stack>
  );
}

export function VapPage() {
  const [mode, setMode] = useState<"file" | "microphone">("file");
  return (
    <Stack spacing={1.5}>
      <Stack spacing={0.5} sx={{ alignItems: "flex-start" }}>
        <Typography variant="h1">VAP</Typography>
        <Typography variant="body2" color="text.secondary">
          二人の音声から、どちらが次に発話しそうかを予測します。
        </Typography>
        <Stack
          direction="row"
          sx={{ flexWrap: "wrap" }}
          useFlexGap
          spacing={1.5}
        >
          <Link
            href="https://huggingface.co/maai-kyoto/vap_mc_jp_kyoto"
            target="_blank"
            rel="noreferrer"
            variant="body2"
          >
            maai-kyoto/vap_mc_jp_kyoto
          </Link>
          <Link
            href="https://maai-kyoto.github.io/MaAI/api/models/vap/"
            target="_blank"
            rel="noreferrer"
            variant="body2"
          >
            MaAI の出力仕様
          </Link>
        </Stack>
      </Stack>
      <Paper variant="outlined" sx={{ overflow: "hidden" }}>
        <Tabs
          value={mode}
          onChange={(_, value: "file" | "microphone") => setMode(value)}
          aria-label="入力方法"
          sx={{ px: 2, borderBottom: 1, borderColor: "divider" }}
        >
          <Tab
            id="vap-file-tab"
            aria-controls="vap-file"
            value="file"
            label="音声ファイル"
          />
          <Tab
            id="vap-mic-tab"
            aria-controls="vap-mic"
            value="microphone"
            label="マイク"
          />
        </Tabs>
        <Box
          id="vap-file"
          role="tabpanel"
          aria-labelledby="vap-file-tab"
          hidden={mode !== "file"}
          sx={{ p: { xs: 2, sm: 2 } }}
        >
          <FilePanel />
        </Box>
        <Box
          id="vap-mic"
          role="tabpanel"
          aria-labelledby="vap-mic-tab"
          hidden={mode !== "microphone"}
          sx={{ p: { xs: 2, sm: 2 } }}
        >
          {mode === "microphone" && <MicrophonePanel />}
        </Box>
      </Paper>
    </Stack>
  );
}
