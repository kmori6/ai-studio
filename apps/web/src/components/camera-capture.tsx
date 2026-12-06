import PhotoCameraOutlinedIcon from "@mui/icons-material/PhotoCameraOutlined";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from "@mui/material";
import { useCallback, useEffect, useRef, useState } from "react";

const captureError = "撮影できませんでした。もう一度お試しください。";

export function CameraCapture({
  disabled,
  onCapture,
}: {
  disabled: boolean;
  onCapture: (file: File) => void;
}) {
  const active = useRef<AbortController | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [status, setStatus] = useState<
    "closed" | "starting" | "ready" | "saving"
  >("closed");
  const [error, setError] = useState("");

  useEffect(() => () => active.current?.abort(), []);

  const attachVideo = useCallback(
    (element: HTMLVideoElement | null) => {
      video.current = element;
      if (element) element.srcObject = stream;
    },
    [stream],
  );

  function close() {
    active.current?.abort();
    active.current = null;
    setStream(null);
    setStatus("closed");
  }

  async function open() {
    const request = new AbortController();
    active.current = request;
    setStatus("starting");
    setError("");

    try {
      const source = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 2560 },
          height: { ideal: 1440 },
        },
      });
      const stop = () => {
        for (const track of source.getTracks()) track.stop();
      };
      if (request.signal.aborted) {
        stop();
        return;
      }
      request.signal.addEventListener("abort", stop, { once: true });
      setStream(source);
    } catch {
      if (request.signal.aborted) return;
      setError(
        "カメラを使えません。ブラウザの利用許可を確認するか、ファイルを選んでください。",
      );
    }
  }

  function capture() {
    const frame = video.current;
    const request = active.current;
    if (!request || !frame?.videoWidth || !frame.videoHeight) {
      setError(captureError);
      return;
    }

    const canvas = document.createElement("canvas");
    const scale = Math.min(
      1,
      2400 / Math.max(frame.videoWidth, frame.videoHeight),
    );
    canvas.width = Math.max(1, Math.round(frame.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(frame.videoHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) {
      setError(captureError);
      return;
    }
    context.drawImage(frame, 0, 0, canvas.width, canvas.height);
    setStatus("saving");
    setError("");
    canvas.toBlob(
      (blob) => {
        if (request.signal.aborted) return;
        if (!blob) {
          setError(captureError);
          setStatus("ready");
          return;
        }
        onCapture(new File([blob], "撮影画像.jpg", { type: "image/jpeg" }));
        close();
      },
      "image/jpeg",
      0.95,
    );
  }

  return (
    <>
      <Button
        type="button"
        variant="outlined"
        startIcon={<PhotoCameraOutlinedIcon />}
        onClick={open}
        disabled={disabled}
      >
        カメラで撮影
      </Button>
      <Dialog
        open={status !== "closed"}
        onClose={close}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>カメラで撮影</DialogTitle>
        <DialogContent>
          {error && <Alert severity="error">{error}</Alert>}
          {status === "starting" && !error && (
            <Typography role="status" color="text.secondary">
              カメラを準備しています。
            </Typography>
          )}
          <Box
            component="video"
            ref={attachVideo}
            autoPlay
            muted
            playsInline
            aria-label="カメラのプレビュー"
            onPlaying={() => {
              setStatus((current) =>
                current === "starting" ? "ready" : current,
              );
            }}
            sx={{
              display: stream ? "block" : "none",
              width: "100%",
              maxHeight: "min(56dvh, 420px)",
              objectFit: "contain",
              borderRadius: 1,
            }}
          />
        </DialogContent>
        <DialogActions>
          <Button type="button" onClick={close}>
            キャンセル
          </Button>
          <Button
            type="button"
            variant="contained"
            onClick={capture}
            disabled={status !== "ready"}
          >
            撮影する
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
