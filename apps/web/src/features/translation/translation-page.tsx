import AudioFileOutlinedIcon from "@mui/icons-material/AudioFileOutlined";
import MicRoundedIcon from "@mui/icons-material/MicRounded";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  FormControlLabel,
  LinearProgress,
  Link,
  MenuItem,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { useRef, useState } from "react";
import { useObjectUrl } from "../../hooks/use-object-url";
import { TextTranslation } from "./text-translation";
import { useTranslation } from "./use-translation";

const languages = {
  ja: "日本語",
  en: "英語",
  zh: "中国語",
  ko: "韓国語",
  fr: "フランス語",
  de: "ドイツ語",
  es: "スペイン語",
  it: "イタリア語",
  pt: "ポルトガル語",
  hi: "ヒンディー語",
  id: "インドネシア語",
  vi: "ベトナム語",
  ru: "ロシア語",
};

export function TranslationPage() {
  const [provider, setProvider] = useState<"local" | "cloud">("local");
  const [modality, setModality] = useState<"audio" | "text">("audio");
  const [textPending, setTextPending] = useState(false);
  const [source, setSource] = useState("auto");
  const local = provider === "local";
  const textMode = local && modality === "text";
  const [language, setLanguage] = useState("ja");
  const [audible, setAudible] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [inputError, setInputError] = useState("");
  const filePicker = useRef<HTMLInputElement>(null);
  const translation = useTranslation();
  const inputUrl = useObjectUrl(file);
  const outputUrl = useObjectUrl(translation.output);
  const busy = translation.phase !== "idle";
  const status = {
    idle: translation.completed ? "翻訳完了" : "",
    connecting: local ? "マイクを準備中" : "音声と OpenAI への接続を準備中",
    recording: "録音中",
    translating: "ローカルモデルを準備して翻訳中",
    listening: "マイクから翻訳中",
    streaming: "ファイルを音声の時間に合わせて翻訳中",
    finishing: "最後の翻訳を受信中",
  }[translation.phase];

  return (
    <Stack spacing={1.5}>
      <Box>
        <Typography variant="h1">翻訳</Typography>
        <Link
          href={
            textMode
              ? "https://huggingface.co/tencent/Hy-MT3-1.8B"
              : local
                ? "https://huggingface.co/openai/whisper-large-v3"
                : "https://developers.openai.com/ja-JP/api/docs/models/gpt-realtime-translate"
          }
          target="_blank"
          rel="noreferrer"
          variant="body2"
          underline="hover"
        >
          {textMode
            ? "Hy-MT3-1.8B"
            : local
              ? "Whisper large-v3"
              : "GPT-Realtime-Translate"}
        </Link>
      </Box>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={{ xs: 0, sm: 2 }}
        sx={{ borderBottom: 1, borderColor: "divider" }}
      >
        <Tabs
          value={provider}
          aria-label="翻訳の実行先"
          onChange={(_, next: "local" | "cloud") => {
            setProvider(next);
            setInputError("");
            translation.clear();
          }}
        >
          <Tab label="ローカル" value="local" disabled={busy || textPending} />
          <Tab label="クラウド" value="cloud" disabled={busy || textPending} />
        </Tabs>
        {local && (
          <Tabs
            value={modality}
            aria-label="翻訳する入力の種類"
            onChange={(_, next: "audio" | "text") => setModality(next)}
          >
            <Tab label="音声" value="audio" disabled={busy || textPending} />
            <Tab label="テキスト" value="text" disabled={busy || textPending} />
          </Tabs>
        )}
      </Stack>
      <Box hidden={!textMode}>
        <TextTranslation onPendingChange={setTextPending} />
      </Box>
      <Box
        sx={{
          display: textMode ? "none" : "grid",
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            md: "minmax(0, 0.9fr) minmax(0, 1.1fr)",
          },
          gap: 1.5,
          alignItems: "start",
        }}
      >
        <Card>
          <CardContent>
            <Stack spacing={1.5}>
              <Typography variant="h2">
                {local ? "オフライン翻訳 · 英語" : "リアルタイム翻訳"}
              </Typography>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                {local ? (
                  <TextField
                    select
                    fullWidth
                    size="small"
                    label="音声の言語"
                    value={source}
                    onChange={(event) => setSource(event.target.value)}
                    disabled={busy}
                  >
                    <MenuItem value="auto">自動検出</MenuItem>
                    {Object.entries(languages).map(([code, label]) => (
                      <MenuItem key={code} value={code}>
                        {label}
                      </MenuItem>
                    ))}
                  </TextField>
                ) : (
                  <TextField
                    select
                    size="small"
                    label="翻訳先の言語"
                    fullWidth
                    value={language}
                    onChange={(event) => setLanguage(event.target.value)}
                    disabled={busy}
                  >
                    {Object.entries(languages).map(([code, label]) => (
                      <MenuItem key={code} value={code}>
                        {label}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              </Stack>
              {!local && (
                <FormControlLabel
                  control={
                    <Switch
                      checked={audible}
                      onChange={(event) => setAudible(event.target.checked)}
                      disabled={busy}
                    />
                  }
                  label="翻訳音声をリアルタイムで再生"
                />
              )}
              <Stack sx={{ flexWrap: "wrap", gap: 1 }} direction="row">
                {translation.phase === "listening" ||
                translation.phase === "recording" ? (
                  <Button
                    variant="contained"
                    color="error"
                    onClick={translation.stop}
                  >
                    {local ? "録音を停止" : "停止して完了"}
                  </Button>
                ) : (
                  <Button
                    variant="contained"
                    startIcon={<MicRoundedIcon />}
                    disabled={busy}
                    onClick={() => {
                      setInputError("");
                      if (local) void translation.record(setFile);
                      else void translation.start(null, language, audible);
                    }}
                  >
                    {local ? "録音する" : "マイクで開始"}
                  </Button>
                )}
                <Button
                  variant="outlined"
                  startIcon={<AudioFileOutlinedIcon />}
                  disabled={busy}
                  onClick={() => filePicker.current?.click()}
                >
                  音声ファイルを選ぶ
                </Button>
                <input
                  ref={filePicker}
                  type="file"
                  hidden
                  aria-label="翻訳する音声ファイル"
                  accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac,.webm"
                  onChange={(event) => {
                    const next = event.target.files?.[0];
                    event.target.value = "";
                    if (!next) return;
                    if (!next.size || next.size > 50_000_000) {
                      setInputError(
                        "50 MB 以下の音声ファイルを選んでください。",
                      );
                      return;
                    }
                    setInputError("");
                    setFile(next);
                  }}
                />
              </Stack>
              {file && (
                <Stack spacing={0.75}>
                  <Stack
                    direction="row"
                    spacing={0.5}
                    sx={{
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <Typography
                      variant="body2"
                      sx={{ overflowWrap: "anywhere" }}
                    >
                      {file.name}
                    </Typography>
                    <Button
                      size="small"
                      disabled={busy}
                      onClick={() => setFile(null)}
                    >
                      取り外す
                    </Button>
                  </Stack>
                  {inputUrl && (
                    // biome-ignore lint/a11y/useMediaCaption: User-provided audio is previewed before translation.
                    <audio
                      controls
                      aria-label="入力音声"
                      src={inputUrl}
                      style={{ width: "100%" }}
                    />
                  )}
                  <Button
                    variant="contained"
                    disabled={busy}
                    onClick={() => {
                      setInputError("");
                      if (local) void translation.translateFile(file, source);
                      else void translation.start(file, language, audible);
                    }}
                  >
                    {local ? "翻訳する" : "ファイルをストリーミング"}
                  </Button>
                </Stack>
              )}
              {(inputError || translation.error) && (
                <Alert severity="error">
                  {inputError || translation.error}
                </Alert>
              )}
              {busy && (
                <Stack spacing={0.5}>
                  <Typography variant="body2" role="status">
                    {status}
                  </Typography>
                  {translation.phase !== "listening" &&
                    translation.phase !== "recording" && (
                      <LinearProgress
                        aria-label="翻訳の進捗"
                        variant={
                          translation.phase === "streaming"
                            ? "determinate"
                            : "indeterminate"
                        }
                        value={translation.progress * 100}
                      />
                    )}
                  {!local && (
                    <Button
                      onClick={translation.cancel}
                      size="small"
                      sx={{ alignSelf: "start" }}
                    >
                      中止
                    </Button>
                  )}
                </Stack>
              )}
              <Typography variant="caption" color="text.secondary">
                {local
                  ? "音声をローカルで英語に翻訳します。"
                  : "入力音声を OpenAI に送信します。"}{" "}
                ファイルは 5 分・50 MB まで。
              </Typography>
            </Stack>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <Stack spacing={1.5}>
              <Typography variant="h2">翻訳結果</Typography>
              <Box
                aria-live="polite"
                sx={{
                  maxHeight: { md: local ? "29dvh" : "40dvh" },
                  overflowY: "auto",
                  whiteSpace: "pre-wrap",
                  overflowWrap: "anywhere",
                }}
              >
                {translation.text || (
                  <Typography color="text.secondary" variant="body2">
                    {translation.completed
                      ? "翻訳できる発話がありませんでした。"
                      : "入力した音声の翻訳がここに表示されます。"}
                  </Typography>
                )}
              </Box>
              {local && translation.transcript && (
                <>
                  <Typography variant="subtitle2" component="h3">
                    原文の文字起こし
                  </Typography>
                  <Box
                    sx={{
                      maxHeight: { md: "25dvh" },
                      overflowY: "auto",
                      whiteSpace: "pre-wrap",
                      overflowWrap: "anywhere",
                    }}
                  >
                    {translation.transcript}
                  </Box>
                </>
              )}
              {!local && outputUrl && (
                <>
                  {/* biome-ignore lint/a11y/useMediaCaption: The generated transcript is displayed above the audio. */}
                  <audio
                    controls
                    aria-label="翻訳音声"
                    src={outputUrl}
                    style={{ width: "100%" }}
                  />
                  <Button
                    component="a"
                    href={outputUrl}
                    download="translation.wav"
                    size="small"
                    sx={{ alignSelf: "start" }}
                  >
                    翻訳音声を保存
                  </Button>
                </>
              )}
            </Stack>
          </CardContent>
        </Card>
      </Box>
    </Stack>
  );
}
