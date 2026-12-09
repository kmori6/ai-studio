import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import UploadFileOutlinedIcon from "@mui/icons-material/UploadFileOutlined";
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
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { type SubmitEvent, useEffect, useRef, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { CameraCapture } from "../../components/camera-capture";
import { useObjectUrl } from "../../hooks/use-object-url";
import { submitOnEnter } from "../../lib/submit-on-enter";
import { generateVideo, type VideoMode } from "./api";

const imageTypes = ["image/jpeg", "image/png", "image/webp"];
const imageLimit = 8 * 1024 * 1024;

export function VideoGenerationPage() {
  const [mode, setMode] = useState<VideoMode>("local");
  const [prompt, setPrompt] = useState("");
  const [aspectRatio, setAspectRatio] = useState("16:9");
  const [cloudResolution, setCloudResolution] = useState("720p");
  const [localResolution, setLocalResolution] = useState("preview");
  const [cloudDuration, setCloudDuration] = useState("5");
  const [localDuration, setLocalDuration] = useState("2");
  const [steps, setSteps] = useState("50");
  const [seed, setSeed] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [result, setResult] = useState<Awaited<
    ReturnType<typeof generateVideo>
  > | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const imageUrl = useObjectUrl(image);
  const videoUrl = useObjectUrl(result?.file ?? null);
  const local = mode === "local";

  useEffect(() => () => request.current?.abort(), []);

  function selectImage(file: File) {
    if (!imageTypes.includes(file.type) || file.size > imageLimit) {
      setError("8 MiB 以下の JPEG、PNG、WebP を選んでください。");
      return;
    }
    setError("");
    setImage(file);
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current || !prompt.trim()) return;
    const data = new FormData();
    data.set("prompt", prompt.trim());
    data.set("duration", local ? localDuration : cloudDuration);
    data.set("aspect_ratio", aspectRatio);
    data.set("resolution", local ? localResolution : cloudResolution);
    if (local) {
      data.set("steps", steps);
      if (seed) data.set("seed", seed);
    }
    if (image) data.set("image", image);
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    try {
      const video = await generateVideo(mode, data, controller.signal);
      if (!controller.signal.aborted) setResult(video);
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(
          cause instanceof Error
            ? cause.message
            : "動画を生成できませんでした。",
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <Stack spacing={1.5}>
      <Typography variant="h1">動画生成</Typography>
      <ToggleButtonGroup
        value={mode}
        exclusive
        size="small"
        disabled={busy}
        aria-label="動画生成モード"
        onChange={(_, next: VideoMode | null) => {
          if (next && next !== mode) {
            setMode(next);
            setError("");
            setResult(null);
          }
        }}
      >
        <ToggleButton value="local">ローカル</ToggleButton>
        <ToggleButton value="cloud">Gemini</ToggleButton>
      </ToggleButtonGroup>
      <Box
        sx={{
          display: "grid",
          gap: 1.5,
          gridTemplateColumns: { md: "minmax(0, 1fr) minmax(0, 1.2fr)" },
          alignItems: "start",
        }}
      >
        <Paper variant="outlined" sx={{ p: 2, minWidth: 0 }}>
          <Stack component="form" spacing={1.5} onSubmit={submit}>
            <Box>
              <Typography variant="subtitle2">
                {local ? "Wan2.2-TI2V-5B" : "Gemini Omni 1.2 Flash"}
              </Typography>
              {local ? (
                <Typography variant="caption" color="text.secondary">
                  無音の動画を生成します。初回は
                  <Link component={RouterLink} to="/models">
                    モデル管理
                  </Link>
                  で約 34.2 GB の重みを取得してください。
                </Typography>
              ) : (
                <Typography variant="caption" color="text.secondary">
                  入力は Google に送信され、API 利用料が発生します。
                </Typography>
              )}
            </Box>
            <TextField
              label="動画の説明"
              multiline
              minRows={3}
              maxRows={6}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={submitOnEnter}
              placeholder="例　窓辺の風鈴が風で揺れ、午後の日差しがガラスに反射する。"
              required
              disabled={busy}
              slotProps={{ htmlInput: { maxLength: 4000 } }}
            />
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
              <TextField
                select
                label="画面比率"
                value={aspectRatio}
                onChange={(event) => setAspectRatio(event.target.value)}
                size="small"
                fullWidth
                disabled={busy}
              >
                <MenuItem value="16:9">{local ? "横長" : "横長 16:9"}</MenuItem>
                <MenuItem value="9:16">{local ? "縦長" : "縦長 9:16"}</MenuItem>
              </TextField>
              <TextField
                select
                label="解像度"
                value={local ? localResolution : cloudResolution}
                onChange={(event) =>
                  (local ? setLocalResolution : setCloudResolution)(
                    event.target.value,
                  )
                }
                size="small"
                fullWidth
                disabled={busy}
              >
                {local
                  ? [
                      <MenuItem key="preview" value="preview">
                        288p
                      </MenuItem>,
                      <MenuItem key="standard" value="standard">
                        480p
                      </MenuItem>,
                    ]
                  : ["360p", "720p", "1080p", "4k"].map((value) => (
                      <MenuItem key={value} value={value}>
                        {value === "4k" ? "4K" : value}
                      </MenuItem>
                    ))}
              </TextField>
              <TextField
                label="長さ（秒）"
                type="number"
                value={local ? localDuration : cloudDuration}
                onChange={(event) =>
                  (local ? setLocalDuration : setCloudDuration)(
                    event.target.value,
                  )
                }
                size="small"
                fullWidth
                disabled={busy}
                required
                slotProps={{
                  htmlInput: {
                    min: local ? 1 : 3,
                    max: local ? 5 : 15,
                    step: 1,
                  },
                }}
              />
            </Stack>
            {local && (
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                <TextField
                  label="推論ステップ"
                  type="number"
                  value={steps}
                  onChange={(event) => setSteps(event.target.value)}
                  helperText="少ないほど速くなります。"
                  size="small"
                  fullWidth
                  disabled={busy}
                  required
                  slotProps={{ htmlInput: { min: 1, max: 50, step: 1 } }}
                />
                <TextField
                  label="シード"
                  type="number"
                  value={seed}
                  onChange={(event) => setSeed(event.target.value)}
                  helperText="空欄ならランダム"
                  size="small"
                  fullWidth
                  disabled={busy}
                  slotProps={{
                    htmlInput: { min: 0, max: 4294967295, step: 1 },
                  }}
                />
              </Stack>
            )}
            <Stack spacing={0.75}>
              <Stack
                direction="row"
                spacing={1}
                useFlexGap
                sx={{ flexWrap: "wrap" }}
              >
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<UploadFileOutlinedIcon />}
                  onClick={() => picker.current?.click()}
                  disabled={busy}
                >
                  参照画像を選ぶ
                </Button>
                <CameraCapture disabled={busy} onCapture={selectImage} />
                <input
                  ref={picker}
                  type="file"
                  accept={imageTypes.join(",")}
                  aria-label="参照画像"
                  hidden
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    if (file) selectImage(file);
                    event.currentTarget.value = "";
                  }}
                />
              </Stack>
              {image && (
                <Stack
                  direction="row"
                  spacing={1}
                  sx={{ alignItems: "center" }}
                >
                  {imageUrl && (
                    <Box
                      component="img"
                      src={imageUrl}
                      alt="参照画像のプレビュー"
                      sx={{ width: 48, height: 40, objectFit: "contain" }}
                    />
                  )}
                  <Typography
                    variant="caption"
                    sx={{ overflowWrap: "anywhere" }}
                  >
                    {image.name}
                  </Typography>
                  <Button
                    size="small"
                    disabled={busy}
                    onClick={() => setImage(null)}
                  >
                    取り外す
                  </Button>
                </Stack>
              )}
            </Stack>
            <Button
              type="submit"
              variant="contained"
              disabled={busy || !prompt.trim()}
            >
              動画を生成
            </Button>
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2, minWidth: 0 }}>
          <Stack spacing={1.5}>
            <Typography variant="h2">生成結果</Typography>
            {busy && (
              <Box role="status">
                <Typography variant="body2" sx={{ mb: 1 }}>
                  動画を生成しています。数分かかることがあります。
                </Typography>
                <LinearProgress aria-label="動画を生成中" />
              </Box>
            )}
            {videoUrl && result ? (
              <>
                {/* biome-ignore lint/a11y/useMediaCaption: The output is a generated video without captions. */}
                <video
                  controls
                  playsInline
                  src={videoUrl}
                  aria-label="生成した動画"
                  style={{
                    width: "100%",
                    maxHeight: "min(52vh, 460px)",
                    background: "black",
                  }}
                />
                <Button
                  href={videoUrl}
                  download={result.file.name}
                  startIcon={<DownloadRoundedIcon />}
                  sx={{ alignSelf: "flex-start" }}
                >
                  MP4 を保存
                </Button>
                {result.seed && (
                  <Typography variant="caption" color="text.secondary">
                    シード {result.seed}
                  </Typography>
                )}
              </>
            ) : !busy ? (
              <Typography variant="body2" color="text.secondary">
                生成した動画をここで再生できます。
              </Typography>
            ) : null}
          </Stack>
        </Paper>
      </Box>
    </Stack>
  );
}
