import AttachFileOutlinedIcon from "@mui/icons-material/AttachFileOutlined";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import MicOutlinedIcon from "@mui/icons-material/MicOutlined";
import StopRoundedIcon from "@mui/icons-material/StopRounded";
import {
  Alert,
  Box,
  Button,
  LinearProgress,
  Link,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { useObjectUrl } from "../../hooks/use-object-url";
import { recordFile } from "../../lib/audio-input";
import { separateAudio } from "./api";

const maxAudioBytes = 32 * 1024 * 1024;
const recordingLimitMs = 29_500;

function SpeakerTrack({ file, number }: { file: File; number: number }) {
  const url = useObjectUrl(file);
  const title = `話者 ${number}`;
  return (
    <Stack spacing={0.5}>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
        <Typography variant="subtitle2">{title}</Typography>
        {url && (
          <Button
            component="a"
            href={url}
            download={file.name}
            size="small"
            startIcon={<DownloadRoundedIcon />}
            aria-label={`${title} の WAV を保存`}
          >
            WAV を保存
          </Button>
        )}
      </Stack>
      <Box
        component="audio"
        controls
        preload="metadata"
        src={url ?? undefined}
        aria-label={`${title} の音声`}
        sx={{ width: "100%" }}
      />
    </Stack>
  );
}

export function SpeechSeparationPage() {
  const [input, setInput] = useState<File | null>(null);
  const [tracks, setTracks] = useState<readonly [File, File] | null>(null);
  const [operation, setOperation] = useState<"recording" | "separating" | null>(
    null,
  );
  const [stopRecording, setStopRecording] = useState<(() => void) | null>(null);
  const [error, setError] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const inputUrl = useObjectUrl(input);

  useEffect(() => () => request.current?.abort(), []);

  function selectAudio(file: File) {
    if (!file.size || file.size > maxAudioBytes) {
      setError("32 MB 以下の音声ファイルを選んでください。");
      return;
    }
    setInput(file);
    setTracks(null);
    setError("");
  }

  async function run(kind: "recording" | "separating") {
    if (request.current || (kind === "separating" && !input)) return;
    const controller = new AbortController();
    request.current = controller;
    setOperation(kind);
    setError("");
    let recordingTimer: number | undefined;
    try {
      if (kind === "recording") {
        const file = await recordFile(
          controller.signal,
          (stop) => {
            setStopRecording(() => stop);
            recordingTimer = window.setTimeout(stop, recordingLimitMs);
          },
          { raw: true },
        );
        if (!controller.signal.aborted) selectAudio(file);
      } else if (input) {
        setTracks(null);
        const result = await separateAudio(input, controller.signal);
        if (!controller.signal.aborted) setTracks(result);
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(
          cause instanceof Error
            ? cause.message
            : "音声を分離できませんでした。",
        );
      }
    } finally {
      window.clearTimeout(recordingTimer);
      if (!controller.signal.aborted) {
        request.current = null;
        setOperation(null);
        setStopRecording(null);
      }
    }
  }

  return (
    <Stack spacing={1.5}>
      <Stack spacing={0.5}>
        <Typography variant="h1">音声分離</Typography>
        <Typography variant="body2" color="text.secondary">
          重なった2人の声を、別々の音声に分けます。
        </Typography>
        <Stack direction="row" spacing={1.5}>
          <Link
            variant="caption"
            href="https://huggingface.co/alibabasglab/MossFormer2_SS_16K"
            target="_blank"
            rel="noreferrer"
          >
            MossFormer2_SS_16K
          </Link>
          <Link variant="caption" component={RouterLink} to="/models">
            モデル管理
          </Link>
        </Stack>
      </Stack>
      <Box
        sx={{
          display: "grid",
          gap: 1.5,
          gridTemplateColumns: { md: "repeat(2, minmax(0, 1fr))" },
          alignItems: "start",
        }}
      >
        <Paper variant="outlined" sx={{ p: 2, minWidth: 0 }}>
          <Stack spacing={1.25}>
            <Typography variant="h2">入力音声</Typography>
            <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 1 }}>
              <Button
                variant="outlined"
                size="small"
                startIcon={<AttachFileOutlinedIcon />}
                disabled={operation !== null}
                onClick={() => picker.current?.click()}
              >
                音声ファイルを選ぶ
              </Button>
              <input
                ref={picker}
                type="file"
                hidden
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
                variant="outlined"
                size="small"
                startIcon={
                  stopRecording ? <StopRoundedIcon /> : <MicOutlinedIcon />
                }
                disabled={operation !== null && !stopRecording}
                onClick={() => {
                  if (stopRecording) {
                    setStopRecording(null);
                    stopRecording();
                  } else {
                    void run("recording");
                  }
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
                ? "録音中 · 最大30秒"
                : (input?.name ?? "30秒・32 MBまで")}
            </Typography>
            {inputUrl && (
              <Box
                component="audio"
                controls
                preload="metadata"
                src={inputUrl}
                aria-label="入力音声のプレビュー"
                sx={{ width: "100%" }}
              />
            )}
            <Button
              variant="contained"
              disabled={!input || operation !== null}
              onClick={() => void run("separating")}
              sx={{ alignSelf: "flex-start" }}
            >
              音声を分離する
            </Button>
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2, minWidth: 0 }}>
          <Stack spacing={1.25}>
            <Typography variant="h2">分離した音声</Typography>
            {operation === "separating" ? (
              <Stack spacing={0.75}>
                <Typography variant="body2" role="status">
                  音声を分離中です。初回はモデルを取得します。
                </Typography>
                <LinearProgress aria-label="音声分離の進行状況" />
              </Stack>
            ) : tracks ? (
              <>
                <SpeakerTrack file={tracks[0]} number={1} />
                <SpeakerTrack file={tracks[1]} number={2} />
              </>
            ) : (
              <Typography variant="body2" color="text.secondary">
                分離すると、話者ごとに再生・保存できます。
              </Typography>
            )}
          </Stack>
        </Paper>
      </Box>
    </Stack>
  );
}
