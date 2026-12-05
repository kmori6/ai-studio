import GraphicEqRounded from "@mui/icons-material/GraphicEqRounded";
import TuneRounded from "@mui/icons-material/TuneRounded";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  LinearProgress,
  Link,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { useObjectUrl } from "../../hooks/use-object-url";
import { synthesizeAudio } from "./api";

const modelUrl = "https://huggingface.co/Aratako/Irodori-TTS-v4.1-Small";
const exampleText =
  "窓を開けると、雨上がりの風が入ってきました。今日は少し遠くまで歩いてみましょう。";
const exampleCaption = "ゆっくりと、親しみのある落ち着いた声で語りかける。";

const fields = [
  {
    name: "seconds",
    label: "長さ（秒）",
    value: "",
    min: 0.5,
    max: 30,
    step: 0.1,
    help: "空欄ならモデルが自動で推定します。",
  },
  {
    name: "duration_scale",
    label: "長さの倍率",
    value: "1",
    min: 0.5,
    max: 2,
    step: 0.05,
    help: "自動推定の長さを調整します。大きいほどゆっくりになります。",
  },
  {
    name: "num_steps",
    label: "推論ステップ数",
    value: "40",
    min: 4,
    max: 100,
    step: 1,
    help: "ノイズから音声を生成する反復回数です。",
  },
  {
    name: "seed",
    label: "シード",
    value: "",
    min: 0,
    max: 4294967295,
    step: 1,
    help: "空欄なら毎回ランダムに選びます。",
  },
  {
    name: "cfg_scale_text",
    label: "文章の強さ",
    value: "3",
    min: 0,
    max: 10,
    step: 0.1,
    help: "読み上げる文章をどれだけ強く反映するかを調整します。",
  },
  {
    name: "cfg_scale_caption",
    label: "スタイルの強さ",
    value: "3",
    min: 0,
    max: 10,
    step: 0.1,
    help: "声や話し方の指定をどれだけ強く反映するかを調整します。",
  },
  {
    name: "cfg_scale_speaker",
    label: "参照音声の強さ",
    value: "5",
    min: 0,
    max: 10,
    step: 0.1,
    help: "参照音声の声質を反映する強さです。",
  },
] as const;

const defaults: Record<string, string> = Object.fromEntries(
  fields.map(({ name, value }) => [name, value]),
);

export function TtsPage() {
  const [text, setText] = useState("");
  const [caption, setCaption] = useState("");
  const [references, setReferences] = useState<{ id: string; file: File }[]>(
    [],
  );
  const [settings, setSettings] = useState(defaults);
  const [draft, setDraft] = useState(defaults);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [result, setResult] = useState<Awaited<
    ReturnType<typeof synthesizeAudio>
  > | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const latest = useRef<AbortController | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const url = useObjectUrl(result?.file ?? null);

  useEffect(() => () => latest.current?.abort(), []);

  function addReferences(files: File[]) {
    const next = [
      ...references,
      ...files.map((file) => ({ id: crypto.randomUUID(), file })),
    ];
    if (
      next.length > 4 ||
      next.reduce((bytes, { file }) => bytes + file.size, 0) > 32 * 1024 * 1024
    ) {
      setError("参照音声は 4 ファイル、合計 32 MB まで選べます。");
      return;
    }
    setError("");
    setReferences(next);
  }

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text.trim() || busy) return;
    const controller = new AbortController();
    latest.current = controller;
    const body = new FormData();
    body.set("text", text.trim());
    if (caption.trim()) body.set("caption", caption.trim());
    for (const [key, value] of Object.entries(settings)) {
      if (value !== "") body.set(key, value);
    }
    for (const { file } of references) body.append("references", file);
    setBusy(true);
    setError("");
    try {
      const generated = await synthesizeAudio(body, controller.signal);
      if (!controller.signal.aborted) setResult(generated);
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(
          cause instanceof Error ? cause.message : "音声合成に失敗しました。",
        );
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <Stack spacing={1.5}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1}
        sx={{ alignItems: { sm: "center" }, justifyContent: "space-between" }}
      >
        <Stack spacing={0.25}>
          <Typography variant="h1">音声合成</Typography>
          <Link
            href={modelUrl}
            target="_blank"
            rel="noreferrer"
            variant="body2"
          >
            Irodori-TTS-v4.1-Small
          </Link>
        </Stack>
        <Link component={RouterLink} to="/models" variant="body2">
          モデル管理
        </Link>
      </Stack>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            md: "minmax(0, 1.5fr) minmax(0, 1fr)",
          },
          alignItems: "start",
          gap: 1.5,
        }}
      >
        <Paper
          component="form"
          variant="outlined"
          onSubmit={generate}
          sx={{ p: { xs: 1.5, sm: 2 }, minWidth: 0 }}
        >
          <Stack spacing={1.5}>
            <Stack
              direction="row"
              spacing={1}
              sx={{
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
              }}
            >
              <Typography variant="h2">入力</Typography>
              <Button
                size="small"
                disabled={busy}
                onClick={() => {
                  setText(exampleText);
                  setCaption(exampleCaption);
                }}
              >
                例文を入れる
              </Button>
            </Stack>
            <TextField
              label="読み上げる文章"
              multiline
              minRows={3}
              maxRows={5}
              size="small"
              value={text}
              disabled={busy}
              onChange={(event) => setText(event.target.value)}
              slotProps={{ htmlInput: { maxLength: 250 } }}
              helperText={`${text.length} / 250 文字。対応する絵文字で声の表情を指定できます。`}
            />
            <TextField
              label="声・話し方（任意）"
              placeholder="例　明るく、友人に話しかけるように"
              multiline
              minRows={2}
              maxRows={3}
              size="small"
              value={caption}
              disabled={busy}
              onChange={(event) => setCaption(event.target.value)}
              slotProps={{ htmlInput: { maxLength: 300 } }}
              helperText="声の特徴や感情を文章で指定します。参照音声と組み合わせることもできます。"
            />
            <Divider />
            <Stack spacing={0.75}>
              <Stack
                direction="row"
                spacing={1}
                sx={{
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                }}
              >
                <Typography variant="h2">参照音声（任意）</Typography>
                <Button
                  variant="outlined"
                  size="small"
                  disabled={busy || references.length >= 4}
                  onClick={() => picker.current?.click()}
                >
                  音声ファイルを追加
                </Button>
              </Stack>
              <input
                ref={picker}
                type="file"
                multiple
                hidden
                accept="audio/*,.wav,.mp3,.m4a,.ogg,.flac,.webm,.opus,.aac"
                onChange={(event) => {
                  addReferences(Array.from(event.currentTarget.files ?? []));
                  event.currentTarget.value = "";
                }}
              />
              <Typography variant="caption" color="text.secondary">
                声質を参照する音声です。利用許可のある音声を合計 120 秒・32 MB
                まで追加できます。
              </Typography>
              {references.length > 0 && (
                <Stack
                  direction="row"
                  useFlexGap
                  sx={{ flexWrap: "wrap", gap: 0.75 }}
                >
                  {references.map(({ id, file }) => (
                    <Chip
                      key={id}
                      size="small"
                      label={file.name}
                      sx={{ maxWidth: "100%" }}
                      onDelete={
                        busy
                          ? undefined
                          : () =>
                              setReferences(
                                references.filter(
                                  (reference) => reference.id !== id,
                                ),
                              )
                      }
                    />
                  ))}
                </Stack>
              )}
            </Stack>
            {error && <Alert severity="error">{error}</Alert>}
            <Stack
              direction="row"
              spacing={1}
              useFlexGap
              sx={{ flexWrap: "wrap" }}
            >
              <Button
                type="submit"
                variant="contained"
                disabled={busy || !text.trim()}
                startIcon={<GraphicEqRounded />}
              >
                音声を合成
              </Button>
              <Button
                startIcon={<TuneRounded />}
                variant="outlined"
                disabled={busy}
                onClick={() => {
                  setDraft(settings);
                  setSettingsOpen(true);
                }}
              >
                合成設定
              </Button>
            </Stack>
          </Stack>
        </Paper>
        <Paper
          component="section"
          aria-labelledby="tts-result"
          variant="outlined"
          sx={{ p: { xs: 1.5, sm: 2 }, minWidth: 0 }}
        >
          <Stack spacing={1.25}>
            <Typography id="tts-result" variant="h2">
              合成結果
            </Typography>
            {busy && (
              <>
                <Typography
                  role="status"
                  variant="body2"
                  color="text.secondary"
                >
                  モデルの準備・合成中…
                </Typography>
                <LinearProgress aria-label="音声合成の進行状況" />
              </>
            )}
            {url && result ? (
              <>
                {/* biome-ignore lint/a11y/useMediaCaption: The input text provides the generated speech content. */}
                <audio
                  key={url}
                  src={url}
                  controls
                  aria-label="合成した音声"
                  style={{ width: "100%" }}
                />
                <Button
                  component="a"
                  href={url}
                  download={result.file.name}
                  sx={{ alignSelf: "flex-start" }}
                  variant="outlined"
                >
                  WAV を保存
                </Button>
                {result.seed && (
                  <Typography variant="caption" color="text.secondary">
                    シード {result.seed} ·{" "}
                    {result.watermarked ? "電子透かしあり" : "電子透かしなし"}
                  </Typography>
                )}
              </>
            ) : (
              !busy && (
                <Typography variant="body2" color="text.secondary">
                  合成した音声をここで再生・保存できます。
                </Typography>
              )
            )}
          </Stack>
        </Paper>
      </Box>
      <Dialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>合成設定</DialogTitle>
        <DialogContent dividers>
          <Box
            component="form"
            id="tts-settings"
            onSubmit={(event) => {
              event.preventDefault();
              setSettings(draft);
              setSettingsOpen(false);
            }}
            sx={{
              display: "grid",
              gap: 1.5,
              gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
              pt: 0.5,
            }}
          >
            {fields.map(({ name, label, min, max, step, help }) => (
              <TextField
                key={name}
                label={label}
                value={draft[name]}
                type="number"
                size="small"
                helperText={help}
                onChange={(event) =>
                  setDraft({ ...draft, [name]: event.target.value })
                }
                slotProps={{
                  htmlInput: {
                    min,
                    max,
                    step,
                    required: defaults[name] !== "",
                  },
                }}
              />
            ))}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDraft(defaults)}>既定値に戻す</Button>
          <Button type="submit" form="tts-settings" variant="contained">
            適用
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
