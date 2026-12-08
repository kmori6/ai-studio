import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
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
import { useObjectUrl } from "../../hooks/use-object-url";
import { submitOnEnter } from "../../lib/submit-on-enter";
import { generateImage, type ImageMode } from "./api";

const cloudModels = ["gpt-image-2.6-sunburst", "gpt-image-2.6-flare"] as const;
const localModel = "Ming-Image-0.2-Design";
const imageSizes = [
  ["1024x1024", "正方形 · 1024 × 1024"],
  ["1536x1024", "横長 · 1536 × 1024"],
  ["1024x1536", "縦長 · 1024 × 1536"],
] as const;

export function ImageGenerationPage() {
  const [mode, setMode] = useState<ImageMode>("local");
  const [model, setModel] = useState<string>(cloudModels[0]);
  const [prompt, setPrompt] = useState("");
  const [size, setSize] = useState("1024x1024");
  const [quality, setQuality] = useState("medium");
  const [steps, setSteps] = useState("12");
  const [seed, setSeed] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<
    (Awaited<ReturnType<typeof generateImage>> & { model: string }) | null
  >(null);
  const request = useRef<AbortController | null>(null);
  const url = useObjectUrl(result?.file ?? null);

  useEffect(() => () => request.current?.abort(), []);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current || !prompt.trim()) return;
    const body = new FormData();
    body.set("prompt", prompt.trim());
    body.set("size", size);
    if (mode === "cloud") {
      body.set("model", model.trim());
      body.set("quality", quality);
    } else {
      body.set("steps", steps);
      if (seed) body.set("seed", seed);
    }
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    try {
      const image = await generateImage(mode, body, controller.signal);
      if (!controller.signal.aborted) {
        setResult({
          ...image,
          model: mode === "local" ? localModel : model.trim(),
        });
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(
          cause instanceof Error
            ? cause.message
            : "画像を生成できませんでした。",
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
      <Stack
        direction="row"
        useFlexGap
        spacing={1.5}
        sx={{ flexWrap: "wrap", alignItems: "center" }}
      >
        <Typography variant="h1">画像生成</Typography>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={mode}
          disabled={busy}
          aria-label="実行モード"
          onChange={(_, value: ImageMode | null) => {
            if (value) {
              setMode(value);
              setError("");
            }
          }}
        >
          <ToggleButton value="local">ローカル</ToggleButton>
          <ToggleButton value="cloud">クラウド</ToggleButton>
        </ToggleButtonGroup>
        {mode === "local" && (
          <Link variant="caption" component={RouterLink} to="/models">
            モデル管理
          </Link>
        )}
      </Stack>
      <Box
        sx={{
          display: "grid",
          gap: 1.5,
          gridTemplateColumns: { md: "minmax(0, 1fr) minmax(0, 1.2fr)" },
          alignItems: "start",
        }}
      >
        <Paper variant="outlined" sx={{ p: 2, minWidth: 0 }}>
          <Stack component="form" spacing={1.25} onSubmit={submit}>
            {mode === "local" ? (
              <Link
                variant="caption"
                href="https://huggingface.co/inclusionAI/Ming-Image-0.2-Design"
                target="_blank"
                rel="noreferrer"
                sx={{ alignSelf: "flex-start" }}
              >
                {localModel} · INT8 / W4A8
              </Link>
            ) : (
              <>
                <TextField
                  label="OpenAI モデル ID"
                  required
                  size="small"
                  disabled={busy}
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                  slotProps={{
                    htmlInput: {
                      list: "image-generation-models",
                      maxLength: 120,
                    },
                  }}
                />
                <datalist id="image-generation-models">
                  {cloudModels.map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </>
            )}
            <TextField
              label="画像の説明"
              placeholder="例　雨上がりの夜の商店街。提灯に「夏祭り」と書かれている。"
              multiline
              minRows={3}
              maxRows={7}
              required
              disabled={busy}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={submitOnEnter}
              slotProps={{ htmlInput: { maxLength: 4000 } }}
            />
            <TextField
              select
              label="大きさ"
              size="small"
              disabled={busy}
              value={size}
              onChange={(event) => setSize(event.target.value)}
            >
              {imageSizes.map(([value, label]) => (
                <MenuItem key={value} value={value}>
                  {label}
                </MenuItem>
              ))}
            </TextField>
            {mode === "cloud" ? (
              <TextField
                select
                label="画質"
                size="small"
                disabled={busy}
                value={quality}
                onChange={(event) => setQuality(event.target.value)}
              >
                <MenuItem value="low">低</MenuItem>
                <MenuItem value="medium">標準</MenuItem>
                <MenuItem value="high">高</MenuItem>
              </TextField>
            ) : (
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                <TextField
                  label="推論ステップ数"
                  type="number"
                  size="small"
                  fullWidth
                  required
                  disabled={busy}
                  value={steps}
                  onChange={(event) => setSteps(event.target.value)}
                  slotProps={{ htmlInput: { min: 1, max: 30, step: 1 } }}
                />
                <TextField
                  label="シード（任意）"
                  type="number"
                  size="small"
                  fullWidth
                  disabled={busy}
                  value={seed}
                  onChange={(event) => setSeed(event.target.value)}
                  slotProps={{
                    htmlInput: {
                      min: 0,
                      max: Number.MAX_SAFE_INTEGER,
                      step: 1,
                    },
                  }}
                />
              </Stack>
            )}
            <Button
              type="submit"
              variant="contained"
              disabled={
                busy || !prompt.trim() || (mode === "cloud" && !model.trim())
              }
              sx={{ alignSelf: "flex-start" }}
            >
              画像を生成する
            </Button>
            {mode === "cloud" && (
              <Typography variant="caption" color="text.secondary">
                説明は OpenAI に送信され、API 利用料が発生します。
              </Typography>
            )}
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2, minWidth: 0 }}>
          <Stack spacing={1.25}>
            <Stack
              direction="row"
              spacing={1.5}
              sx={{ alignItems: "center", justifyContent: "space-between" }}
            >
              <Typography variant="h2">生成結果</Typography>
              {url && result && (
                <Button
                  component="a"
                  href={url}
                  download={result.file.name}
                  size="small"
                  startIcon={<DownloadRoundedIcon />}
                >
                  PNG を保存
                </Button>
              )}
            </Stack>
            {busy && (
              <Stack spacing={0.75}>
                <Typography variant="body2" role="status">
                  {mode === "local"
                    ? "画像を生成中です。初回はモデルを取得します。"
                    : "OpenAI で画像を生成中です。"}
                </Typography>
                <LinearProgress aria-label="画像生成の進行状況" />
              </Stack>
            )}
            {url && result ? (
              <>
                <Box
                  component="img"
                  src={url}
                  alt="生成した画像"
                  sx={{
                    width: "100%",
                    maxHeight: "min(58vh, 640px)",
                    objectFit: "contain",
                  }}
                />
                <Typography variant="caption" color="text.secondary">
                  {result.model}
                  {result.seed === null ? "" : ` · シード ${result.seed}`}
                </Typography>
              </>
            ) : (
              !busy && (
                <Typography variant="body2" color="text.secondary">
                  生成すると、ここからプレビューと保存ができます。
                </Typography>
              )
            )}
          </Stack>
        </Paper>
      </Box>
    </Stack>
  );
}
