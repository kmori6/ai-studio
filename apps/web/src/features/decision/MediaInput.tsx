import FileAudio from "@mui/icons-material/AudioFileOutlined";
import X from "@mui/icons-material/CloseRounded";
import FileImage from "@mui/icons-material/ImageOutlined";
import Mic from "@mui/icons-material/MicRounded";
import Camera from "@mui/icons-material/PhotoCameraOutlined";
import Square from "@mui/icons-material/StopRounded";
import Upload from "@mui/icons-material/UploadFileOutlined";
import { Box, Button, Stack, Typography } from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { useObjectUrl } from "../../hooks/use-object-url";

export type MediaActivity = "idle" | "requesting" | "recording" | "camera";

const maxFileSize = 20 * 1024 * 1024;

export function MediaInput({
  mode,
  file,
  activity,
  disabled,
  onFile,
  onActivity,
  onError,
}: {
  mode: "audio" | "image";
  file: File | null;
  activity: MediaActivity;
  disabled: boolean;
  onFile: (file: File | null) => void;
  onActivity: (activity: MediaActivity) => void;
  onError: (message: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const generation = useRef(0);
  const [videoReady, setVideoReady] = useState(false);
  const preview = useObjectUrl(file);

  useEffect(() => {
    return () => {
      generation.current++;
      stream.current?.getTracks().forEach((track) => {
        track.stop();
      });
    };
  }, []);

  useEffect(() => {
    if (activity === "camera" && video.current)
      video.current.srcObject = stream.current;
  }, [activity]);

  function stopMedia() {
    generation.current++;
    stream.current?.getTracks().forEach((track) => {
      track.stop();
    });
    stream.current = null;
    recorder.current = null;
    setVideoReady(false);
    onActivity("idle");
  }

  function attachFile(next: File) {
    stopMedia();
    if (!next.size) {
      onError("ファイルが空です。別のファイルを選んでください。");
    } else if (next.size > maxFileSize) {
      onError("20 MB 以下のファイルを選んでください。");
    } else {
      onFile(next);
      onError("");
    }
  }

  async function startMedia() {
    stopMedia();
    const request = generation.current;
    onError("");
    onActivity("requesting");

    try {
      const source = await navigator.mediaDevices.getUserMedia(
        mode === "audio"
          ? { audio: true }
          : { video: { facingMode: "environment" } },
      );
      if (request !== generation.current) {
        source.getTracks().forEach((track) => {
          track.stop();
        });
        return;
      }
      stream.current = source;

      if (mode === "image") {
        onActivity("camera");
        return;
      }

      const session = new MediaRecorder(source);
      recorder.current = session;
      const chunks: Blob[] = [];
      session.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      session.onstop = () => {
        if (request !== generation.current) return;
        if (!chunks.length) {
          stopMedia();
          onError(
            "録音データを取得できませんでした。もう一度録音してください。",
          );
          return;
        }
        const mime = session.mimeType || "audio/webm";
        const extension = mime.startsWith("audio/mp4")
          ? "m4a"
          : mime.startsWith("audio/ogg")
            ? "ogg"
            : "webm";
        attachFile(new File(chunks, `recording.${extension}`, { type: mime }));
      };
      session.onerror = () => {
        if (request !== generation.current) return;
        stopMedia();
        onError(
          "録音に失敗しました。もう一度録音するか、ファイルを選んでください。",
        );
      };
      session.start();
      onActivity("recording");
    } catch {
      if (request !== generation.current) return;
      stopMedia();
      const device = mode === "audio" ? "マイク" : "カメラ";
      onError(
        `${device}を使えません。ブラウザの権限を確認するか、ファイルを選んでください。`,
      );
    }
  }

  function capture() {
    const frame = video.current;
    if (!frame?.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = frame.videoWidth;
    canvas.height = frame.videoHeight;
    canvas.getContext("2d")?.drawImage(frame, 0, 0);

    const request = generation.current;
    canvas.toBlob(
      (blob) => {
        if (request !== generation.current) return;
        if (!blob) {
          onError("画像を取り込めませんでした。もう一度撮影してください。");
          return;
        }
        attachFile(new File([blob], "capture.jpg", { type: "image/jpeg" }));
      },
      "image/jpeg",
      0.9,
    );
  }

  return (
    <Stack
      spacing={1.5}
      sx={{
        p: { xs: 2, md: 1.5 },
        minWidth: 0,
        bgcolor: "background.default",
        border: 1,
        borderColor: "divider",
        borderRadius: 2,
      }}
    >
      <input
        ref={input}
        type="file"
        aria-label={mode === "audio" ? "音声ファイル" : "画像ファイル"}
        accept={mode === "audio" ? "audio/*" : "image/*"}
        hidden
        onChange={(event) => {
          const picked = event.target.files?.[0];
          if (picked) attachFile(picked);
          event.target.value = "";
        }}
      />
      {activity === "camera" ? (
        <>
          <Box
            sx={{
              "& video": {
                display: "block",
                width: "100%",
                maxHeight: {
                  xs: 290,
                  md: "clamp(90px, calc(30dvh - 90px), 180px)",
                },
                objectFit: "contain",
                borderRadius: 1,
                bgcolor: "text.primary",
              },
            }}
          >
            <video
              ref={video}
              onLoadedMetadata={() => setVideoReady(true)}
              autoPlay
              playsInline
              muted
              aria-label="カメラのプレビュー"
            />
          </Box>
          <Stack
            direction="row"
            spacing={1}
            sx={{ justifyContent: "flex-end", flexWrap: "wrap" }}
          >
            <Button onClick={stopMedia}>キャンセル</Button>
            <Button
              variant="contained"
              startIcon={<Camera sx={{ fontSize: 17 }} />}
              disabled={!videoReady}
              onClick={capture}
            >
              撮影する
            </Button>
          </Stack>
        </>
      ) : file ? (
        <Stack
          direction={{ xs: "column", md: mode === "image" ? "row" : "column" }}
          spacing={1.25}
          sx={{ alignItems: { md: mode === "image" ? "center" : "stretch" } }}
        >
          <Stack
            direction="row"
            spacing={1}
            sx={{
              alignItems: "center",
              justifyContent: "space-between",
              flex: 1,
              minWidth: 0,
            }}
          >
            <Stack
              direction="row"
              spacing={1}
              sx={{ alignItems: "center", minWidth: 0 }}
            >
              {mode === "audio" ? (
                <FileAudio sx={{ fontSize: 18 }} />
              ) : (
                <FileImage sx={{ fontSize: 18 }} />
              )}
              <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
                {file.name}
              </Typography>
            </Stack>
            <Button
              size="small"
              disabled={disabled}
              onClick={() => {
                onFile(null);
                onError("");
              }}
              startIcon={<X sx={{ fontSize: 16 }} />}
              sx={{ flexShrink: 0 }}
            >
              削除
            </Button>
          </Stack>
          {preview &&
            (mode === "image" ? (
              <Box
                component="img"
                src={preview}
                alt="判定に使う画像"
                sx={{
                  display: "block",
                  width: { xs: "100%", md: "36%" },
                  flexShrink: 0,
                  maxHeight: { xs: 250, md: "min(18dvh, 180px)" },
                  objectFit: "contain",
                  borderRadius: 1,
                }}
              />
            ) : (
              <Box sx={{ "& audio": { display: "block", width: "100%" } }}>
                {/* biome-ignore lint/a11y/useMediaCaption: Playback previews a recording supplied by the user. */}
                <audio
                  controls
                  src={preview}
                  aria-label="判定に使う音声のプレビュー"
                />
              </Box>
            ))}
        </Stack>
      ) : (
        <>
          <Typography
            component="div"
            variant="body2"
            color="text.secondary"
            role="status"
          >
            {activity === "recording"
              ? "録音中です。録音を停止して判定に進みます。"
              : activity === "requesting"
                ? "ブラウザの利用許可を待っています。"
                : "ファイルを選ぶ場合は 20 MB 以下にしてください。"}
          </Typography>
          <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
            {activity === "recording" ? (
              <Button
                variant="contained"
                color="error"
                startIcon={<Square sx={{ fontSize: 15 }} />}
                onClick={() => {
                  if (recorder.current?.state === "recording")
                    recorder.current.stop();
                }}
              >
                録音を停止
              </Button>
            ) : (
              <Button
                variant="outlined"
                disabled={activity === "requesting"}
                onClick={startMedia}
                startIcon={
                  mode === "audio" ? (
                    <Mic sx={{ fontSize: 17 }} />
                  ) : (
                    <Camera sx={{ fontSize: 17 }} />
                  )
                }
              >
                {mode === "audio" ? "録音する" : "カメラで撮影"}
              </Button>
            )}
            <Button
              variant="outlined"
              color="inherit"
              disabled={activity === "recording"}
              onClick={() => input.current?.click()}
              startIcon={<Upload sx={{ fontSize: 17 }} />}
            >
              ファイルを選択
            </Button>
          </Stack>
        </>
      )}
    </Stack>
  );
}
