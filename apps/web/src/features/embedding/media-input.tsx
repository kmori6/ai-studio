import AttachFileOutlinedIcon from "@mui/icons-material/AttachFileOutlined";
import MicOutlinedIcon from "@mui/icons-material/MicOutlined";
import {
  Alert,
  Box,
  Button,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { CameraCapture } from "../../components/camera-capture";
import { recordFile } from "../../lib/audio-input";
import { submitOnEnter } from "../../lib/submit-on-enter";
import {
  type EmbeddingInput,
  type MediaKind,
  mediaKinds,
  modalityLabels,
} from "./api";

const accepts = {
  image: ".png,.jpg,.jpeg,.webp",
  audio: "audio/*,.wav,.mp3,.m4a,.ogg,.flac,.webm",
  video: "video/*,.mp4,.mov,.webm,.mkv",
};

export function MediaInput({
  input,
  busy,
  onChange,
  onRecording,
}: {
  input: EmbeddingInput;
  busy: boolean;
  onChange: (input: EmbeddingInput) => void;
  onRecording: (recording: boolean) => void;
}) {
  const recording = useRef<AbortController | null>(null);
  const pickers = useRef<Partial<Record<MediaKind, HTMLInputElement | null>>>(
    {},
  );
  const [recordingState, setRecordingState] = useState<
    "idle" | "preparing" | "recording"
  >("idle");
  const [stopRecording, setStopRecording] = useState<(() => void) | null>(null);
  const [error, setError] = useState("");

  useEffect(() => () => recording.current?.abort(), []);

  function select(kind: MediaKind, file?: File) {
    if (file && (!file.size || file.size > 32 * 1024 * 1024)) {
      setError(
        `${modalityLabels[kind]}は 32 MB 以下のファイルを選んでください。`,
      );
      return;
    }
    setError("");
    onChange({ ...input, [kind]: file });
  }

  async function record() {
    if (recording.current) return;
    const request = new AbortController();
    recording.current = request;
    onRecording(true);
    setRecordingState("preparing");
    setError("");
    try {
      const audio = await recordFile(request.signal, (stop) => {
        setStopRecording(() => stop);
        setRecordingState("recording");
      });
      if (!request.signal.aborted) select("audio", audio);
    } catch (cause) {
      if (!request.signal.aborted) {
        setError(
          cause instanceof Error
            ? cause.message
            : "音声を録音できませんでした。",
        );
      }
    } finally {
      if (!request.signal.aborted) {
        recording.current = null;
        onRecording(false);
        setStopRecording(null);
        setRecordingState("idle");
      }
    }
  }

  const disabled = busy || recordingState !== "idle";

  return (
    <Stack spacing={1.25}>
      <TextField
        label="テキスト"
        value={input.text}
        onChange={(event) => onChange({ ...input, text: event.target.value })}
        onKeyDown={submitOnEnter}
        disabled={disabled}
        multiline
        minRows={3}
        maxRows={6}
        slotProps={{ htmlInput: { maxLength: 8000 } }}
        helperText="Enter で実行 · Shift+Enter で改行"
      />
      <Stack spacing={0.75}>
        {mediaKinds.map((kind) => {
          const label = modalityLabels[kind];
          const file = input[kind];
          return (
            <Box key={kind}>
              <Stack
                direction="row"
                useFlexGap
                sx={{ gap: 0.75, flexWrap: "wrap" }}
              >
                <Button
                  type="button"
                  variant="outlined"
                  size="small"
                  disabled={disabled}
                  startIcon={<AttachFileOutlinedIcon />}
                  onClick={() => pickers.current[kind]?.click()}
                >
                  {label}を選ぶ
                </Button>
                <input
                  ref={(element) => {
                    pickers.current[kind] = element;
                  }}
                  hidden
                  type="file"
                  accept={accepts[kind]}
                  aria-label={`${label}ファイル`}
                  disabled={disabled}
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = "";
                    if (file) select(kind, file);
                  }}
                />
                {kind === "image" && (
                  <CameraCapture
                    disabled={disabled}
                    onCapture={(value) => select("image", value)}
                  />
                )}
                {kind === "audio" && (
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<MicOutlinedIcon />}
                    disabled={busy || recordingState === "preparing"}
                    onClick={() => {
                      if (recordingState === "recording") stopRecording?.();
                      else void record();
                    }}
                  >
                    {recordingState === "recording" ? "録音を停止" : "録音する"}
                  </Button>
                )}
              </Stack>
              {file && (
                <Stack
                  direction="row"
                  useFlexGap
                  sx={{ alignItems: "center", gap: 0.75 }}
                >
                  <Typography
                    variant="caption"
                    sx={{ overflowWrap: "anywhere" }}
                  >
                    {file.name}
                  </Typography>
                  <Button
                    size="small"
                    sx={{ flexShrink: 0 }}
                    disabled={disabled}
                    onClick={() => select(kind)}
                    aria-label={`${label}を取り外す`}
                  >
                    取り外す
                  </Button>
                </Stack>
              )}
            </Box>
          );
        })}
      </Stack>
      {recordingState === "preparing" && (
        <Typography role="status">マイクを準備しています。</Typography>
      )}
      {recordingState === "recording" && (
        <Typography role="status">録音中</Typography>
      )}
      {error && <Alert severity="error">{error}</Alert>}
      <Typography variant="caption" color="text.secondary">
        テキストとメディアを組み合わせられます。ファイルは各32 MB・合計64
        MB、音声と動画は各60秒まで。
      </Typography>
    </Stack>
  );
}
