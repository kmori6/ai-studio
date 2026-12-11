import {
  Alert,
  Button,
  FormControlLabel,
  Link,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import { type SubmitEvent, useEffect, useRef, useState } from "react";
import { useObjectUrl } from "../../hooks/use-object-url";
import { decodeFile, encodeMonoWav, recordFile } from "../../lib/audio-input";
import { audioBase64, type Model, type Voice, voiceApi } from "./cloud-api";

type Mode = "design" | "remix" | "replicate";
type Clip = "reference" | "consent";

function VoiceRecording({
  label,
  file,
  onFile,
  disabled,
  maxSeconds,
  onRecording,
}: {
  label: string;
  file: File | null;
  onFile: (file: File | null) => void;
  disabled: boolean;
  maxSeconds: number;
  onRecording: (recording: boolean) => void;
}) {
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const preview = useObjectUrl(file);

  useEffect(() => () => active.current?.abort(), []);

  async function record() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setError("");
    setRecording(true);
    onRecording(true);
    let timeout: number | undefined;
    try {
      const capture = await recordFile(controller.signal, (finish) => {
        stop.current = finish;
        timeout = window.setTimeout(finish, maxSeconds * 1000);
      });
      onFile(capture);
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(
          cause instanceof Error ? cause.message : "録音に失敗しました。",
        );
    } finally {
      window.clearTimeout(timeout);
      active.current = null;
      stop.current = null;
      if (!controller.signal.aborted) {
        setRecording(false);
        onRecording(false);
      }
    }
  }

  return (
    <Stack spacing={0.75}>
      <Typography variant="subtitle2">{label}</Typography>
      <Stack
        direction="row"
        spacing={1}
        sx={{ flexWrap: "wrap", alignItems: "center" }}
      >
        <Button component="label" disabled={disabled || recording}>
          ファイルを選択
          <input
            type="file"
            hidden
            accept="audio/*,.wav,.mp3,.m4a,.ogg,.webm,.flac"
            onChange={(event) => {
              const selected = event.target.files?.[0];
              if (selected) onFile(selected);
              event.target.value = "";
            }}
          />
        </Button>
        <Button
          type="button"
          disabled={disabled && !recording}
          onClick={() => {
            if (!recording) void record();
            else if (stop.current) stop.current();
            else {
              active.current?.abort();
              setRecording(false);
              onRecording(false);
            }
          }}
        >
          {recording ? "録音を停止" : "録音する"}
        </Button>
        {file && (
          <Button
            type="button"
            disabled={disabled || recording}
            onClick={() => onFile(null)}
          >
            取り消す
          </Button>
        )}
      </Stack>
      {file && <Typography variant="body2">{file.name}</Typography>}
      {preview && (
        // biome-ignore lint/a11y/useMediaCaption: These are the user's reference and consent recordings.
        <audio
          controls
          src={preview}
          aria-label={label}
          style={{ width: "100%" }}
        />
      )}
      {error && <Alert severity="error">{error}</Alert>}
    </Stack>
  );
}

async function wavData(file: File, reference: boolean) {
  if (file.size > 16 * 1024 * 1024)
    throw new Error("音声ファイルは16 MB以下にしてください。");
  const audio = await decodeFile(file, 24000);
  if (reference && (audio.duration < 10 || audio.duration > 30)) {
    throw new Error("参照音声は10〜30秒にしてください。");
  }
  if (!reference && audio.duration > 60)
    throw new Error("同意音声は60秒以下にしてください。");
  return audioBase64(encodeMonoWav(audio, "voice.wav"));
}

export function VoiceCreation({
  model,
  busy,
  onBusy,
  onCreated,
  initialBase,
}: {
  model: Model;
  busy: boolean;
  onBusy: (busy: boolean) => void;
  onCreated: (voice: Voice) => void;
  initialBase: string;
}) {
  const [mode, setMode] = useState<Mode>(initialBase ? "remix" : "design");
  const [name, setName] = useState("");
  const [language, setLanguage] = useState("");
  const [gender, setGender] = useState("");
  const [prompt, setPrompt] = useState("");
  const [base, setBase] = useState(initialBase);
  const [source, setSource] = useState<File | null>(null);
  const [consent, setConsent] = useState<File | null>(null);
  const [store, setStore] = useState(true);
  const [error, setError] = useState("");
  const [recording, setRecording] = useState<Clip | null>(null);
  const active = useRef<AbortController | null>(null);

  useEffect(() => () => active.current?.abort(), []);

  const replicate = mode === "replicate";
  const remix = mode === "remix";
  const valid = replicate
    ? source && consent
    : prompt.trim() && (!remix || base.trim());

  async function create(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || recording || !valid || active.current) return;
    const request = new AbortController();
    active.current = request;
    onBusy(true);
    setError("");
    try {
      const options: Record<string, unknown> = {
        mode,
        model,
        display_name: name.trim(),
      };
      if (replicate && source && consent) {
        const [sourceAudio, consentAudio] = await Promise.all([
          wavData(source, true),
          wavData(consent, false),
        ]);
        options.source_audio = sourceAudio;
        options.consent_audio = consentAudio;
        options.store = store;
      } else {
        options.prompt = prompt.trim();
        options.language_code = language.trim();
        options.gender = gender;
        if (remix) options.base_voice = base.trim();
      }
      const voice = await voiceApi<Voice>("", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(options),
        signal: request.signal,
      });
      if (!voice.key && !voice.id)
        throw new Error("Gemini から音声 ID が返りませんでした。");
      onCreated(voice);
    } catch (cause) {
      if (!request.signal.aborted)
        setError(
          cause instanceof Error ? cause.message : "声を作成できませんでした。",
        );
    } finally {
      active.current = null;
      onBusy(false);
    }
  }

  return (
    <Stack component="form" onSubmit={create} spacing={1.5} sx={{ pt: 1 }}>
      <TextField
        select
        label="作成方法"
        value={mode}
        disabled={busy || !!recording}
        onChange={(event) => {
          setMode(event.target.value as Mode);
          setError("");
        }}
      >
        <MenuItem value="design">声を設計</MenuItem>
        <MenuItem value="remix">既存の声をリミックス</MenuItem>
        <MenuItem value="replicate">同意付きで声を複製</MenuItem>
      </TextField>
      <TextField
        label="表示名"
        value={name}
        disabled={busy}
        onChange={(event) => setName(event.target.value)}
        slotProps={{ htmlInput: { maxLength: 120 } }}
      />
      {replicate ? (
        <>
          <Typography variant="body2">
            同じ成人の話者から、10〜30秒の参照音声と、本人が同意文を読み上げた音声を用意します。
          </Typography>
          <Typography variant="body2">
            私はこの音声の所有者であり、Googleがこの音声を使用して音声合成モデルを作成することを承認します。
          </Typography>
          <Link
            href="https://aistudio.google.com/docs/voice-replication#consent-phrases-by-language"
            target="_blank"
            rel="noreferrer"
            variant="body2"
          >
            言語ごとの同意文
          </Link>
          <VoiceRecording
            label="参照音声"
            file={source}
            onFile={setSource}
            maxSeconds={30}
            disabled={busy || recording === "consent"}
            onRecording={(value) => setRecording(value ? "reference" : null)}
          />
          <VoiceRecording
            label="本人の同意音声"
            file={consent}
            onFile={setConsent}
            maxSeconds={60}
            disabled={busy || recording === "reference"}
            onRecording={(value) => setRecording(value ? "consent" : null)}
          />
          <FormControlLabel
            control={
              <Switch
                checked={store}
                disabled={busy}
                onChange={(_, checked) => setStore(checked)}
              />
            }
            label="Google プロジェクトに声を保存"
          />
          <Typography variant="body2" color="text.secondary">
            {store
              ? "保存した声は、最終使用から1年間利用できます。"
              : "保存をオフにすると、7日間有効な音声キーが返ります。"}
          </Typography>
        </>
      ) : (
        <>
          {remix && (
            <TextField
              label="元の声"
              value={base}
              required
              disabled={busy}
              onChange={(event) => setBase(event.target.value)}
              helperText="既成音声名、ライブラリの ID、または設計した音声の ID"
            />
          )}
          <TextField
            label={remix ? "声の変更指示" : "声の説明"}
            value={prompt}
            multiline
            rows={3}
            required
            disabled={busy}
            onChange={(event) => setPrompt(event.target.value)}
            slotProps={{ htmlInput: { maxLength: 2000 } }}
          />
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
            <TextField
              fullWidth
              label="言語コード"
              placeholder="ja-JP"
              value={language}
              disabled={busy}
              onChange={(event) => setLanguage(event.target.value)}
            />
            <TextField
              fullWidth
              select
              label="声の性別"
              value={gender}
              disabled={busy}
              onChange={(event) => setGender(event.target.value)}
            >
              <MenuItem value="">指定なし</MenuItem>
              <MenuItem value="female">女性</MenuItem>
              <MenuItem value="male">男性</MenuItem>
              <MenuItem value="neutral">ニュートラル</MenuItem>
            </TextField>
          </Stack>
          <Typography variant="body2" color="text.secondary">
            {remix
              ? "Flash で作成した新しい声が Google プロジェクトに保存されます。"
              : "設計した声が Google プロジェクトに保存されます。"}
          </Typography>
        </>
      )}
      {error && <Alert severity="error">{error}</Alert>}
      <Button
        type="submit"
        variant="contained"
        disabled={busy || !!recording || !valid}
      >
        声を作成
      </Button>
    </Stack>
  );
}
