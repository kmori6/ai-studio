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
import { checkResponse } from "../../lib/api";
import { submitOnEnter } from "../../lib/submit-on-enter";

type Mode = "local" | "cloud";
type Result = { file: File; seed: string | null };

export function MusicGenerationPage() {
  const [mode, setMode] = useState<Mode>("local");
  const [prompt, setPrompt] = useState("");
  const [lyrics, setLyrics] = useState("");
  const [language, setLanguage] = useState("ja");
  const [duration, setDuration] = useState("30");
  const [seed, setSeed] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const audioUrl = useObjectUrl(result?.file ?? null);
  const local = mode === "local";
  const hasLyrics = Boolean(lyrics.trim());

  useEffect(() => () => request.current?.abort(), []);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!prompt.trim() || request.current) return;
    const data = new FormData();
    data.set("prompt", prompt.trim());
    if (hasLyrics) data.set("lyrics", lyrics.trim());
    if (local) {
      data.set("language", language);
      data.set("duration", duration);
      if (seed) data.set("seed", seed);
    }
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    try {
      const response = await checkResponse(
        await fetch(`/api/music-generation/${mode}`, {
          method: "POST",
          body: data,
          signal: controller.signal,
        }),
      );
      const body = await response.blob();
      const type = local ? "audio/wav" : "audio/mpeg";
      if (!body.size || body.type !== type) {
        throw new Error("生成した音楽ファイルを取得できませんでした。");
      }
      if (!controller.signal.aborted) {
        setResult({
          file: new File([body], local ? "ace-step.wav" : "lyria.mp3", {
            type,
          }),
          seed: response.headers.get("x-music-seed"),
        });
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(
          cause instanceof Error
            ? cause.message
            : "音楽を生成できませんでした。",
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
      <Typography variant="h1">音楽生成</Typography>
      <ToggleButtonGroup
        value={mode}
        exclusive
        size="small"
        disabled={busy}
        aria-label="音楽生成モード"
        onChange={(_, next: Mode | null) => {
          if (next && next !== mode) {
            setMode(next);
            setResult(null);
            setError("");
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
          alignItems: "start",
          gridTemplateColumns: { md: "minmax(0, 1fr) minmax(0, 1fr)" },
        }}
      >
        <Paper variant="outlined" sx={{ p: 2, minWidth: 0 }}>
          <Stack component="form" spacing={1.5} onSubmit={submit}>
            <Box>
              <Typography variant="subtitle2">
                {local ? "ACE-Step 1.5 XL Turbo" : "Google Lyria 3.5"}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {local ? (
                  <>
                    初回は{" "}
                    <Link component={RouterLink} to="/models">
                      モデル管理
                    </Link>{" "}
                    で重みを取得してください。
                  </>
                ) : (
                  "説明と歌詞を Google に送信します。API 利用料が発生します。曲の長さは説明で指定できます。"
                )}
              </Typography>
            </Box>
            <TextField
              label="曲の説明"
              placeholder="例　雨上がりの街を歩くときの、ゆっくりしたピアノとブラシドラムの曲"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={submitOnEnter}
              multiline
              minRows={2}
              maxRows={4}
              required
              disabled={busy}
              slotProps={{ htmlInput: { maxLength: 2000 } }}
            />
            <TextField
              label="歌詞"
              helperText={
                local
                  ? "空欄でインストゥルメンタルになります。"
                  : "空欄なら曲の説明に従います。"
              }
              value={lyrics}
              onChange={(event) => setLyrics(event.target.value)}
              multiline
              minRows={2}
              maxRows={6}
              disabled={busy}
              slotProps={{ htmlInput: { maxLength: 4000 } }}
            />
            {local && (
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                <TextField
                  label="長さ（秒）"
                  type="number"
                  value={duration}
                  size="small"
                  onChange={(event) => setDuration(event.target.value)}
                  slotProps={{ htmlInput: { min: 10, max: 60, step: 1 } }}
                  required
                  fullWidth
                  disabled={busy}
                />
                <TextField
                  label="歌詞の言語"
                  value={language}
                  size="small"
                  select
                  fullWidth
                  onChange={(event) => setLanguage(event.target.value)}
                  disabled={busy || !hasLyrics}
                >
                  <MenuItem value="ja">日本語</MenuItem>
                  <MenuItem value="en">英語</MenuItem>
                  <MenuItem value="zh">中国語</MenuItem>
                  <MenuItem value="ko">韓国語</MenuItem>
                </TextField>
                <TextField
                  label="シード"
                  type="number"
                  value={seed}
                  size="small"
                  fullWidth
                  disabled={busy}
                  onChange={(event) => setSeed(event.target.value)}
                  slotProps={{
                    htmlInput: { min: 0, max: 4294967295, step: 1 },
                  }}
                  helperText="空欄でランダム"
                />
              </Stack>
            )}
            <Button
              type="submit"
              variant="contained"
              disabled={busy || !prompt.trim()}
            >
              音楽を生成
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
                  音楽を生成しています。数分かかることがあります。
                </Typography>
                <LinearProgress aria-label="音楽を生成中" />
              </Box>
            )}
            {audioUrl && result ? (
              <>
                {/* biome-ignore lint/a11y/useMediaCaption: The output is a generated music recording. */}
                <audio
                  controls
                  src={audioUrl}
                  aria-label="生成した音楽"
                  style={{ width: "100%" }}
                />
                <Button
                  href={audioUrl}
                  download={result.file.name}
                  startIcon={<DownloadRoundedIcon />}
                  sx={{ alignSelf: "flex-start" }}
                >
                  {result.file.type === "audio/wav"
                    ? "WAV を保存"
                    : "MP3 を保存"}
                </Button>
                {result.seed && (
                  <Typography variant="caption">
                    シード {result.seed}
                  </Typography>
                )}
              </>
            ) : !busy ? (
              <Typography variant="body2" color="text.secondary">
                生成した曲をここで再生できます。
              </Typography>
            ) : null}
          </Stack>
        </Paper>
      </Box>
    </Stack>
  );
}
