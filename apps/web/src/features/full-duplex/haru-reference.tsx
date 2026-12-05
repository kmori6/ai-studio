import MicRounded from "@mui/icons-material/MicRounded";
import StopRounded from "@mui/icons-material/StopRounded";
import UploadFileRounded from "@mui/icons-material/UploadFileRounded";
import { Alert, Button, Stack, Typography } from "@mui/material";
import { useEffect, useRef, useState } from "react";
import type { useReferenceRecording } from "./use-reference-recording";

export type ReferenceAudio = { file: File };

function RecordingPreview({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  return url ? (
    // biome-ignore lint/a11y/useMediaCaption: The player previews the user's own recording.
    <audio
      controls
      src={url}
      aria-label="参照音声を試聴"
      style={{ maxWidth: "100%" }}
    />
  ) : null;
}

export function HaruReference({
  value,
  onChange,
  recording,
  busy,
}: {
  value: ReferenceAudio | null;
  onChange: (reference: ReferenceAudio | null) => void;
  recording: ReturnType<typeof useReferenceRecording>;
  busy: boolean;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const canEdit = !busy && recording.phase === "idle";
  return (
    <Stack spacing={1} sx={{ alignItems: "flex-start" }}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
        {recording.phase === "recording" ? (
          <Button
            variant="outlined"
            color="error"
            startIcon={<StopRounded />}
            onClick={recording.stop}
          >
            録音を終了
          </Button>
        ) : recording.phase === "requesting" ? (
          <Button variant="outlined" onClick={recording.cancel}>
            録音をキャンセル
          </Button>
        ) : (
          <Button
            variant="outlined"
            startIcon={<MicRounded />}
            disabled={!canEdit}
            aria-describedby="reference-help"
            onClick={() => void recording.start()}
          >
            録音する
          </Button>
        )}
        <Button
          variant="outlined"
          startIcon={<UploadFileRounded />}
          disabled={!canEdit}
          aria-describedby="reference-help"
          onClick={() => fileInput.current?.click()}
        >
          参照音声を選ぶ
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="audio/*,.wav,.flac,.mp3,.ogg,.m4a"
          disabled={!canEdit}
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) {
              onChange({ file });
              recording.clearError();
            }
            event.target.value = "";
          }}
        />
        {value && (
          <Button disabled={!canEdit} onClick={() => onChange(null)}>
            参照音声を外す
          </Button>
        )}
      </Stack>
      {recording.phase === "requesting" && (
        <Typography variant="body2" role="status">
          マイクの許可を待っています。
        </Typography>
      )}
      {recording.phase === "recording" && (
        <Stack direction="row" spacing={1} sx={{ alignItems: "baseline" }}>
          <Typography variant="body2" role="status">
            録音中
          </Typography>
          <Typography variant="body2" role="timer">
            {recording.elapsed} 秒
          </Typography>
        </Stack>
      )}
      {recording.phase === "finishing" && (
        <Typography variant="body2" role="status">
          録音を準備中…
        </Typography>
      )}
      <Typography
        id="reference-help"
        variant="body2"
        color="text.secondary"
        sx={{ overflowWrap: "anywhere" }}
      >
        {recording.phase !== "idle" || !value
          ? "任意で Haru の声を指定できます。5〜10 秒ほど一人で話すか、3 秒〜3 分・12 MB 以下の音声を選んでください。"
          : `参照音声に設定済み — ${value.file.name}`}
      </Typography>
      {canEdit && value && <RecordingPreview file={value.file} />}
      {recording.error && <Alert severity="error">{recording.error}</Alert>}
    </Stack>
  );
}
