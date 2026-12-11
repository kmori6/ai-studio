import ExpandMoreRounded from "@mui/icons-material/ExpandMoreRounded";
import GraphicEqRounded from "@mui/icons-material/GraphicEqRounded";
import MicRounded from "@mui/icons-material/MicRounded";
import StopRounded from "@mui/icons-material/StopRounded";
import TuneRounded from "@mui/icons-material/TuneRounded";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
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
import { recordFile } from "../../lib/audio-input";
import { synthesizeAudio } from "./api";

const modelUrl = "https://huggingface.co/Aratako/Irodori-TTS-v5-Small";
const exampleText =
  "窓を開けると、雨上がりの風が入ってきました。[pause] 今日は少し遠くまで歩いてみましょう。";
const exampleVoice = "柔らかい響きの、少し低めの大人の声。";
const exampleStyle = "ゆっくりと、親しみのある落ち着いた話し方。";
const audioAccept = "audio/*,.wav,.mp3,.m4a,.ogg,.flac,.webm,.opus,.aac";
const maxAudioBytes = 32 * 1024 * 1024;
const maxReferenceSeconds = 120;

const fields = [
  {
    name: "seconds",
    label: "長さ（秒）",
    value: "",
    min: 0.5,
    max: 60,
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
    name: "cfg_scale_voice",
    label: "声質の強さ",
    value: "3",
    min: 0,
    max: 10,
    step: 0.1,
    help: "声質の説明を反映する強さです。",
  },
  {
    name: "cfg_scale_style",
    label: "話し方の強さ",
    value: "5",
    min: 0,
    max: 10,
    step: 0.1,
    help: "全体の話し方を反映する強さです。",
  },
  {
    name: "cfg_scale_tag",
    label: "タグの強さ",
    value: "5",
    min: 0,
    max: 10,
    step: 0.1,
    help: "本文中のタグを反映する強さです。",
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

export function LocalTts({ onBusy }: { onBusy: (busy: boolean) => void }) {
  const [text, setText] = useState("");
  const [voiceCaption, setVoiceCaption] = useState("");
  const [styleCaption, setStyleCaption] = useState("");
  const [continuation, setContinuation] = useState<File | null>(null);
  const [originalText, setOriginalText] = useState("");
  const [references, setReferences] = useState<{ id: string; file: File }[]>(
    [],
  );
  const [previewReference, setPreviewReference] = useState<string | null>(null);
  const [recording, setRecording] = useState<"preparing" | "recording" | null>(
    null,
  );
  const [settings, setSettings] = useState(defaults);
  const [draft, setDraft] = useState(defaults);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [result, setResult] = useState<Awaited<
    ReturnType<typeof synthesizeAudio>
  > | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const latest = useRef<AbortController | null>(null);
  const capture = useRef<AbortController | null>(null);
  const stopCapture = useRef<(() => void) | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const continuationPicker = useRef<HTMLInputElement>(null);
  const referenceBytes = references.reduce(
    (bytes, { file }) => bytes + file.size,
    0,
  );
  const readyForContinuation =
    Boolean(continuation) === Boolean(originalText.trim());
  const busy = generating || recording !== null;
  const canAddReference =
    !busy && references.length < 4 && !voiceCaption.trim();
  const referenceUrl = useObjectUrl(
    references.find(({ id }) => id === previewReference)?.file ?? null,
  );
  const url = useObjectUrl(result?.file ?? null);

  useEffect(
    () => () => {
      latest.current?.abort();
      capture.current?.abort();
    },
    [],
  );
  useEffect(() => onBusy(busy), [busy, onBusy]);

  function addReferences(files: File[], showPreview = false) {
    if (!files.length) return;
    if (
      references.length + files.length > 4 ||
      referenceBytes +
        files.reduce((bytes, file) => bytes + file.size, 0) +
        (continuation?.size ?? 0) >
        maxAudioBytes
    ) {
      setError(
        "参照音声は 4 ファイルまで、添付音声は合計 32 MB まで選べます。",
      );
      return;
    }
    setError("");
    const added = files.map((file) => ({ id: crypto.randomUUID(), file }));
    setReferences([...references, ...added]);
    if (showPreview) setPreviewReference(added[0].id);
  }

  async function recordReference() {
    if (!canAddReference || capture.current) return;
    const request = new AbortController();
    capture.current = request;
    setRecording("preparing");
    setError("");
    let timer: number | undefined;
    try {
      const file = await recordFile(request.signal, (stop) => {
        stopCapture.current = stop;
        setRecording("recording");
        timer = window.setTimeout(stop, maxReferenceSeconds * 1000 - 250);
      });
      if (request.signal.aborted) return;
      if (!file.size)
        throw new Error("録音できませんでした。もう一度お試しください。");
      addReferences([file], true);
    } catch (cause) {
      if (!request.signal.aborted) {
        setError(
          cause instanceof Error ? cause.message : "録音に失敗しました。",
        );
      }
    } finally {
      window.clearTimeout(timer);
      if (capture.current === request) {
        stopCapture.current = null;
        capture.current = null;
        setRecording(null);
      }
    }
  }

  function toggleRecording() {
    if (recording === "recording") {
      stopCapture.current?.();
    } else if (recording === "preparing") {
      capture.current?.abort();
      capture.current = null;
      setRecording(null);
    } else {
      void recordReference();
    }
  }

  function selectContinuation(file: File) {
    if (referenceBytes + file.size > maxAudioBytes) {
      setError("添付音声は合計 32 MB まで選べます。");
      return;
    }
    setError("");
    setContinuation(file);
  }

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text.trim() || busy || !readyForContinuation) return;
    const controller = new AbortController();
    latest.current = controller;
    const body = new FormData();
    body.set("text", text.trim());
    if (voiceCaption.trim()) body.set("voice_caption", voiceCaption.trim());
    if (styleCaption.trim()) body.set("style_caption", styleCaption.trim());
    if (continuation) {
      body.set("continuation", continuation);
      body.set("original_text", originalText.trim());
    }
    for (const [key, value] of Object.entries(settings)) {
      if (value !== "") body.set(key, value);
    }
    for (const { file } of references) body.append("references", file);
    setGenerating(true);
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
      if (!controller.signal.aborted) setGenerating(false);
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
          <Link
            href={modelUrl}
            target="_blank"
            rel="noreferrer"
            variant="body2"
          >
            Irodori-TTS-v5-Small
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
                  if (!references.length) setVoiceCaption(exampleVoice);
                  setStyleCaption(exampleStyle);
                }}
              >
                例文を入れる
              </Button>
            </Stack>
            <TextField
              label="読み上げる文章"
              multiline
              minRows={2}
              maxRows={5}
              size="small"
              value={text}
              disabled={busy}
              onChange={(event) => setText(event.target.value)}
              slotProps={{ htmlInput: { maxLength: 1000 } }}
              helperText="タグで間や話し方を指定できます。例 [pause]、<whisper>小声で</whisper>"
            />
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
              <TextField
                label="声質（任意）"
                placeholder="例　柔らかく低めの声"
                size="small"
                fullWidth
                value={voiceCaption}
                disabled={busy || references.length > 0}
                onChange={(event) => setVoiceCaption(event.target.value)}
                slotProps={{ htmlInput: { maxLength: 300 } }}
                helperText="声質の説明と参照音声はどちらか一方を指定できます。"
              />
              <TextField
                label="話し方（任意）"
                placeholder="例　丁寧に、ゆっくりと"
                size="small"
                fullWidth
                value={styleCaption}
                disabled={busy}
                onChange={(event) => setStyleCaption(event.target.value)}
                slotProps={{ htmlInput: { maxLength: 300 } }}
                helperText="全体の感情やテンポを指定します。"
              />
            </Stack>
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
                <Stack
                  direction="row"
                  useFlexGap
                  sx={{ flexWrap: "wrap", gap: 0.75 }}
                >
                  <Button
                    type="button"
                    variant="outlined"
                    size="small"
                    disabled={!canAddReference}
                    onClick={() => picker.current?.click()}
                  >
                    音声ファイルを追加
                  </Button>
                  <Button
                    type="button"
                    variant="outlined"
                    size="small"
                    color={recording === "recording" ? "error" : "primary"}
                    disabled={!recording && !canAddReference}
                    onClick={toggleRecording}
                    startIcon={
                      recording === "recording" ? (
                        <StopRounded />
                      ) : (
                        <MicRounded />
                      )
                    }
                  >
                    {recording === "recording"
                      ? "録音を停止"
                      : recording === "preparing"
                        ? "マイクの準備を中止"
                        : "参照音声を録音"}
                  </Button>
                </Stack>
              </Stack>
              <input
                ref={picker}
                type="file"
                multiple
                hidden
                disabled={!canAddReference}
                aria-label="参照音声ファイル"
                accept={audioAccept}
                onChange={(event) => {
                  addReferences(Array.from(event.currentTarget.files ?? []));
                  event.currentTarget.value = "";
                }}
              />
              <Typography variant="caption" color="text.secondary">
                本人が使用に同意した音声を合計{maxReferenceSeconds}
                秒まで追加できます。
              </Typography>
              {recording && (
                <Typography
                  role="status"
                  variant="body2"
                  color="text.secondary"
                >
                  {recording === "recording"
                    ? "参照音声を録音中…"
                    : "マイクを準備中…"}
                </Typography>
              )}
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
                      color={id === previewReference ? "primary" : "default"}
                      disabled={!!recording}
                      onClick={() => setPreviewReference(id)}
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
              {referenceUrl && (
                // biome-ignore lint/a11y/useMediaCaption: The source recording is provided by the user.
                <audio
                  key={referenceUrl}
                  src={referenceUrl}
                  controls
                  aria-label="参照音声を試聴"
                  style={{ width: "100%" }}
                />
              )}
            </Stack>
            <Accordion
              disableGutters
              variant="outlined"
              sx={{ "&::before": { display: "none" } }}
            >
              <AccordionSummary
                id="tts-continuation"
                aria-controls="tts-continuation-panel"
                expandIcon={<ExpandMoreRounded />}
                sx={{
                  minHeight: 40,
                  "& .MuiAccordionSummary-content": { my: 1 },
                }}
              >
                <Typography variant="body2">
                  続きから合成（任意）
                  {continuation ? ` · ${continuation.name}` : ""}
                </Typography>
              </AccordionSummary>
              <AccordionDetails>
                <Stack spacing={1}>
                  <Stack
                    direction="row"
                    spacing={1}
                    sx={{ alignItems: "center" }}
                  >
                    <Button
                      size="small"
                      variant="outlined"
                      disabled={busy}
                      onClick={() => continuationPicker.current?.click()}
                    >
                      {continuation ? "元音声を変更" : "元音声を追加"}
                    </Button>
                    <input
                      ref={continuationPicker}
                      type="file"
                      aria-label="続きの元音声"
                      hidden
                      disabled={busy}
                      accept={audioAccept}
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0];
                        event.currentTarget.value = "";
                        if (file) selectContinuation(file);
                      }}
                    />
                    {continuation && (
                      <Button
                        size="small"
                        disabled={busy}
                        onClick={() => {
                          setContinuation(null);
                          setOriginalText("");
                        }}
                      >
                        クリア
                      </Button>
                    )}
                  </Stack>
                  <TextField
                    label="元音声の文字起こし"
                    multiline
                    minRows={2}
                    maxRows={4}
                    size="small"
                    value={originalText}
                    disabled={busy}
                    onChange={(event) => setOriginalText(event.target.value)}
                    slotProps={{ htmlInput: { maxLength: 1000 } }}
                    helperText="元音声は60秒までです。「読み上げる文章」には続きの文章を入力してください。"
                  />
                </Stack>
              </AccordionDetails>
            </Accordion>
            {!readyForContinuation && (
              <Typography variant="caption" color="error">
                元音声とその文字起こしを両方指定してください。
              </Typography>
            )}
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
                disabled={busy || !text.trim() || !readyForContinuation}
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
            {generating && (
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
                    シード {result.seed}
                  </Typography>
                )}
              </>
            ) : (
              !generating && (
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
            {fields.map((field) => (
              <TextField
                key={field.name}
                label={field.label}
                value={draft[field.name]}
                type={"min" in field ? "number" : "text"}
                size="small"
                helperText={field.help}
                onChange={(event) =>
                  setDraft({ ...draft, [field.name]: event.target.value })
                }
                slotProps={{
                  htmlInput: {
                    ...("min" in field
                      ? { min: field.min, max: field.max, step: field.step }
                      : { inputMode: "numeric", pattern: "[0-9]{1,19}" }),
                    required: defaults[field.name] !== "",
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
