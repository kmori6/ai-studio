import AttachFileOutlinedIcon from "@mui/icons-material/AttachFileOutlined";
import MicOutlinedIcon from "@mui/icons-material/MicOutlined";
import StopRoundedIcon from "@mui/icons-material/StopRounded";
import {
  Alert,
  Box,
  Button,
  LinearProgress,
  Link,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { useObjectUrl } from "../../hooks/use-object-url";
import { recordFile } from "../../lib/audio-input";
import { type AudioPair, enhanceAudio } from "./api";
import { AudioComparison } from "./audio-comparison";

const modelUrl = "https://huggingface.co/nvidia/NVIDIA-NemotronLabs-RE-USE";

export function OfflineEnhancement() {
  const [input, setInput] = useState<File | null>(null);
  const [bandwidth, setBandwidth] = useState("original");
  const [stopRecording, setStopRecording] = useState<(() => void) | null>(null);
  const [operation, setOperation] = useState<"recording" | "enhancing" | null>(
    null,
  );
  const [result, setResult] = useState<AudioPair | null>(null);
  const [error, setError] = useState("");
  const filePicker = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const recordingLimit = useRef<number | undefined>(undefined);
  const inputUrl = useObjectUrl(input);

  useEffect(
    () => () => {
      request.current?.abort();
      window.clearTimeout(recordingLimit.current);
    },
    [],
  );

  function selectAudio(file: File) {
    if (!file.size || file.size > 32 * 1024 * 1024) {
      setError("32 MB 以下の音声ファイルを選んでください。");
      return;
    }
    setInput(file);
    setResult(null);
    setError("");
  }

  async function run(kind: "recording" | "enhancing") {
    if (request.current || (kind === "enhancing" && !input)) return;
    const controller = new AbortController();
    request.current = controller;
    setOperation(kind);
    setError("");
    try {
      if (kind === "recording") {
        const file = await recordFile(
          controller.signal,
          (stop) => {
            setStopRecording(() => stop);
            recordingLimit.current = window.setTimeout(stop, 59_500);
          },
          { raw: true },
        );
        if (!controller.signal.aborted) selectAudio(file);
      } else if (input) {
        setResult(null);
        const output = await enhanceAudio(input, bandwidth, controller.signal);
        if (!controller.signal.aborted) setResult(output);
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(
          cause instanceof Error
            ? cause.message
            : "音声を処理できませんでした。",
        );
      }
    } finally {
      window.clearTimeout(recordingLimit.current);
      if (!controller.signal.aborted) {
        request.current = null;
        setStopRecording(null);
        setOperation(null);
      }
    }
  }

  return (
    <Stack spacing={1.5}>
      <Stack direction="row" spacing={1.5}>
        <Link
          variant="caption"
          href={modelUrl}
          target="_blank"
          rel="noreferrer"
        >
          NemotronLabs RE-USE
        </Link>
        <Link variant="caption" component={RouterLink} to="/models">
          モデル管理
        </Link>
      </Stack>
      <Box
        sx={{
          display: "grid",
          gap: 1.5,
          gridTemplateColumns: { md: "repeat(2, minmax(0, 1fr))" },
        }}
      >
        <Paper variant="outlined" sx={{ p: 2, minWidth: 0 }}>
          <Stack spacing={1.25}>
            <Typography variant="h2">入力音声</Typography>
            <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 1 }}>
              <Button
                size="small"
                variant="outlined"
                startIcon={<AttachFileOutlinedIcon />}
                disabled={operation !== null}
                onClick={() => filePicker.current?.click()}
              >
                音声ファイルを選ぶ
              </Button>
              <input
                ref={filePicker}
                hidden
                type="file"
                accept="audio/*,.wav,.mp3,.m4a,.ogg,.flac,.webm"
                aria-label="音声ファイル"
                disabled={operation !== null}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (file) selectAudio(file);
                }}
              />
              <Button
                size="small"
                variant="outlined"
                startIcon={
                  stopRecording ? <StopRoundedIcon /> : <MicOutlinedIcon />
                }
                disabled={operation !== null && !stopRecording}
                onClick={() => {
                  if (stopRecording) stopRecording();
                  else void run("recording");
                }}
              >
                {stopRecording ? "録音を停止" : "録音する"}
              </Button>
            </Stack>
            <Typography
              variant="caption"
              color="text.secondary"
              role="status"
              sx={{ overflowWrap: "anywhere" }}
            >
              {stopRecording
                ? "録音中 · 最大60秒"
                : (input?.name ?? "60秒・32 MBまで")}
            </Typography>
            {inputUrl && !result && (
              <Box
                component="audio"
                controls
                preload="metadata"
                src={inputUrl}
                aria-label="入力音声のプレビュー"
                sx={{ width: "100%" }}
              />
            )}
            <TextField
              select
              size="small"
              label="出力サンプルレート"
              value={bandwidth}
              onChange={(event) => setBandwidth(event.target.value)}
              disabled={operation !== null}
              helperText="電話音声などで元より高い値を選ぶと、高域の補完を試せます。"
            >
              <MenuItem value="original">入力と同じ（8〜48 kHz）</MenuItem>
              <MenuItem value="16000">16 kHz</MenuItem>
              <MenuItem value="24000">24 kHz</MenuItem>
              <MenuItem value="32000">32 kHz</MenuItem>
              <MenuItem value="48000">48 kHz</MenuItem>
            </TextField>
            <Button
              variant="contained"
              disabled={!input || operation !== null}
              onClick={() => void run("enhancing")}
              sx={{ alignSelf: "flex-start" }}
            >
              音声を強調する
            </Button>
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2, minWidth: 0 }}>
          <Stack spacing={1.25}>
            <Typography variant="h2">聴き比べ</Typography>
            {operation === "enhancing" ? (
              <Stack spacing={0.75}>
                <Typography variant="body2" role="status">
                  音声を処理中です。初回はモデルを取得します。
                </Typography>
                <LinearProgress aria-label="音声強調の進行状況" />
              </Stack>
            ) : result ? (
              <AudioComparison result={result} />
            ) : (
              <Typography variant="body2" color="text.secondary">
                処理が終わると、元の音声と強調した音声を同じ位置で切り替えられます。
              </Typography>
            )}
          </Stack>
        </Paper>
      </Box>
    </Stack>
  );
}
