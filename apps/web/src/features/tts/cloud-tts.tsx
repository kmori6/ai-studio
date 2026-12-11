import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  LinearProgress,
  Link,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { type SubmitEvent, useEffect, useRef, useState } from "react";
import { useObjectUrl } from "../../hooks/use-object-url";
import { submitOnEnter } from "../../lib/submit-on-enter";
import {
  type Format,
  formats,
  type Model,
  models,
  type Rate,
  type Speaker,
  type SpeechResult,
  synthesizeGemini,
  type Turn,
} from "./cloud-api";
import { VoiceLibrary } from "./voice-library";

const docs = "https://aistudio.google.com/docs/speech-generation";

const initialSpeakers: Speaker[] = [
  { id: 0, name: "話者 A", voice: "Kore" },
  { id: 1, name: "話者 B", voice: "Puck" },
];
const newTurn = (id: number, speaker: number): Turn => ({
  id,
  speaker,
  text: "",
  style: "",
});

export function CloudTts({ onBusy }: { onBusy: (value: boolean) => void }) {
  const [model, setModel] = useState<Model>(models[0]);
  const [dialogue, setDialogue] = useState(false);
  const [single, setSingle] = useState(newTurn(0, 0));
  const [turns, setTurns] = useState<Turn[]>([newTurn(1, 0), newTurn(2, 1)]);
  const [speakers, setSpeakers] = useState(initialSpeakers);
  const ids = useRef(3);
  const [format, setFormat] = useState<Format>("audio/wav");
  const [rate, setRate] = useState<Rate>(24000);
  const [stream, setStream] = useState(false);
  const [voicePicker, setVoicePicker] = useState<number | null>(null);
  const [result, setResult] = useState<SpeechResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [receiving, setReceiving] = useState(false);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const player = useRef<AudioContext | null>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  const preview = useObjectUrl(result?.preview ?? null);
  const download = useObjectUrl(result?.download ?? null);

  useEffect(
    () => onBusy(busy || voicePicker !== null),
    [busy, onBusy, voicePicker],
  );
  useEffect(
    () => () => {
      controller.current?.abort();
      window.clearTimeout(closeTimer.current);
      if (player.current) void player.current.close();
    },
    [],
  );

  function stop() {
    controller.current?.abort();
    window.clearTimeout(closeTimer.current);
    const context = player.current;
    player.current = null;
    if (context) void context.close();
    setPlaying(false);
  }

  function updateSpeaker(id: number, patch: Partial<Speaker>) {
    setSpeakers((values) =>
      values.map((speaker) =>
        speaker.id === id ? { ...speaker, ...patch } : speaker,
      ),
    );
  }

  function removeSpeaker(id: number) {
    const replacement = speakers.find((speaker) => speaker.id !== id);
    if (!replacement) return;
    setTurns((values) =>
      values.map((turn) =>
        turn.speaker === id ? { ...turn, speaker: replacement.id } : turn,
      ),
    );
    setSpeakers((values) => values.filter((speaker) => speaker.id !== id));
  }

  function updateTurn(id: number, patch: Partial<Turn>) {
    if (!dialogue) {
      setSingle((value) => ({ ...value, ...patch }));
    } else {
      setTurns((values) =>
        values.map((turn) => (turn.id === id ? { ...turn, ...patch } : turn)),
      );
    }
  }

  function loadExample() {
    if (dialogue) {
      setTurns([
        {
          ...newTurn(ids.current++, speakers[0].id),
          text: "今朝の庭、見ましたか？",
          style: "明るく、好奇心を込めて",
        },
        {
          ...newTurn(ids.current++, speakers[1].id),
          text: "<sigh> はい。やっと最初の花が咲きましたね。",
          style: "ほっとして、穏やかに",
        },
      ]);
    } else {
      setSingle({
        ...single,
        text: "おはようございます。<short pause> 窓を開けると、春の風が入ってきました。",
        style: "親しみを込めて、ゆっくりと朗読する",
      });
    }
  }

  const selectedSpeakers = dialogue ? speakers : speakers.slice(0, 1);
  const script = dialogue ? turns : [single];
  const valid =
    script.every((turn) => turn.text.trim()) &&
    selectedSpeakers.every(
      (speaker) => speaker.name.trim() && speaker.voice.trim(),
    );
  const telephony = format === "audio/mulaw" || format === "audio/alaw";

  async function generate(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || controller.current) return;
    stop();
    setResult(null);
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    setReceiving(false);
    setError("");
    let context: AudioContext | null = null;
    try {
      if (stream || format !== "audio/wav") {
        context = new AudioContext();
        player.current = context;
        if (stream) await context.resume();
      }
      const speech = await synthesizeGemini(
        {
          model,
          speakers: selectedSpeakers.map(({ name, voice }) => ({
            name: name.trim(),
            voice: voice.trim(),
          })),
          turns: script.map(({ speaker, text, style }) => ({
            speaker: dialogue
              ? selectedSpeakers.findIndex(({ id }) => speaker === id)
              : 0,
            text: text.trim(),
            style: style.trim(),
          })),
          mime: format,
          rate: telephony ? 8000 : rate,
          stream,
        },
        request.signal,
        context,
        () => {
          setReceiving(true);
          setPlaying(true);
        },
      );
      request.signal.throwIfAborted();
      setResult(speech);
      if (context && speech.remaining > 0) {
        closeTimer.current = window.setTimeout(
          stop,
          (speech.remaining + 0.1) * 1000,
        );
      } else if (context) {
        stop();
      }
    } catch (cause) {
      if (!request.signal.aborted) {
        setError(
          cause instanceof Error ? cause.message : "音声合成に失敗しました。",
        );
        stop();
      }
    } finally {
      controller.current = null;
      setBusy(false);
    }
  }

  return (
    <Stack spacing={1.5}>
      <Stack direction="row" spacing={1.5}>
        <Link href={docs} target="_blank" rel="noreferrer" variant="body2">
          Gemini TTS
        </Link>
        <Link
          href="https://aistudio.google.com/docs/pricing#gemini-3.8-flash-lite-tts"
          target="_blank"
          rel="noreferrer"
          variant="body2"
        >
          料金
        </Link>
      </Stack>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { md: "minmax(0, 1.5fr) minmax(0, 1fr)" },
          alignItems: "start",
          gap: 1.5,
        }}
      >
        <Paper
          component="form"
          variant="outlined"
          onSubmit={generate}
          sx={{ p: 2, minWidth: 0 }}
        >
          <Stack spacing={1.5}>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
              <TextField
                select
                fullWidth
                label="モデル"
                value={model}
                disabled={busy}
                onChange={(event) => setModel(event.target.value as Model)}
              >
                <MenuItem value={models[0]}>Gemini 3.8 Flash-Lite TTS</MenuItem>
                <MenuItem value={models[1]}>Gemini 3.8 Flash TTS</MenuItem>
              </TextField>
              <TextField
                select
                fullWidth
                label="話者モード"
                value={dialogue ? "multiple" : "single"}
                disabled={busy}
                onChange={(event) =>
                  setDialogue(event.target.value === "multiple")
                }
              >
                <MenuItem value="single">単一話者</MenuItem>
                <MenuItem value="multiple">複数話者</MenuItem>
              </TextField>
            </Stack>
            {selectedSpeakers.map((speaker, index) => (
              <Stack
                key={speaker.id}
                direction={{ xs: "column", sm: "row" }}
                spacing={1}
              >
                {dialogue && (
                  <TextField
                    label={`話者 ${index + 1} の名前`}
                    value={speaker.name}
                    required
                    disabled={busy}
                    onChange={(event) =>
                      updateSpeaker(speaker.id, { name: event.target.value })
                    }
                    slotProps={{ htmlInput: { maxLength: 60 } }}
                  />
                )}
                <TextField
                  fullWidth
                  label={dialogue ? `話者 ${index + 1} の声` : "声"}
                  value={speaker.voice}
                  required
                  disabled={busy}
                  onChange={(event) =>
                    updateSpeaker(speaker.id, { voice: event.target.value })
                  }
                />
                <Button
                  type="button"
                  variant="outlined"
                  onClick={() => setVoicePicker(speaker.id)}
                  disabled={busy}
                  sx={{ flexShrink: 0 }}
                >
                  音声ライブラリ{dialogue ? ` ${index + 1}` : ""}
                </Button>
                {dialogue && speakers.length > 2 && (
                  <Button
                    type="button"
                    color="error"
                    onClick={() => removeSpeaker(speaker.id)}
                    disabled={busy}
                  >
                    削除
                  </Button>
                )}
              </Stack>
            ))}
            {dialogue && speakers.length < 8 && (
              <Button
                type="button"
                disabled={busy}
                onClick={() =>
                  setSpeakers((values) => [
                    ...values,
                    { id: ids.current++, name: "", voice: "Kore" },
                  ])
                }
                sx={{ alignSelf: "flex-start" }}
              >
                話者を追加
              </Button>
            )}
            <Stack
              direction="row"
              sx={{ justifyContent: "space-between", alignItems: "center" }}
            >
              <Typography variant="h2">台本</Typography>
              <Button type="button" disabled={busy} onClick={loadExample}>
                入力例
              </Button>
            </Stack>
            {script.map((turn, index) => (
              <Stack spacing={1} key={turn.id}>
                {dialogue && (
                  <Stack direction="row" spacing={1}>
                    <TextField
                      select
                      fullWidth
                      size="small"
                      label={`発話 ${index + 1} の話者`}
                      value={turn.speaker}
                      disabled={busy}
                      onChange={(event) =>
                        updateTurn(turn.id, {
                          speaker: Number(event.target.value),
                        })
                      }
                    >
                      {speakers.map(({ id, name }, speakerIndex) => (
                        <MenuItem value={id} key={id}>
                          {name || `話者 ${speakerIndex + 1}`}
                        </MenuItem>
                      ))}
                    </TextField>
                    {turns.length > 1 && (
                      <Button
                        type="button"
                        color="error"
                        sx={{ flexShrink: 0 }}
                        disabled={busy}
                        onClick={() =>
                          setTurns((values) =>
                            values.filter(({ id }) => id !== turn.id),
                          )
                        }
                      >
                        発話を削除
                      </Button>
                    )}
                  </Stack>
                )}
                <TextField
                  label={dialogue ? `本文 ${index + 1}` : "本文"}
                  value={turn.text}
                  multiline
                  minRows={dialogue ? 2 : 4}
                  required
                  disabled={busy}
                  onChange={(event) =>
                    updateTurn(turn.id, { text: event.target.value })
                  }
                  onKeyDown={submitOnEnter}
                  slotProps={{ htmlInput: { maxLength: 16000 } }}
                />
                <TextField
                  label={dialogue ? `話し方 ${index + 1}` : "話し方"}
                  value={turn.style}
                  disabled={busy}
                  onChange={(event) =>
                    updateTurn(turn.id, { style: event.target.value })
                  }
                  placeholder="例　穏やかに、少しゆっくり"
                  slotProps={{ htmlInput: { maxLength: 1000 } }}
                />
              </Stack>
            ))}
            {dialogue && (
              <Button
                type="button"
                disabled={busy || turns.length >= 32}
                onClick={() =>
                  setTurns((values) => [
                    ...values,
                    newTurn(ids.current++, speakers[0].id),
                  ])
                }
                sx={{ alignSelf: "flex-start" }}
              >
                発話を追加
              </Button>
            )}
            <Link
              href={`${docs}#prompting-guide`}
              target="_blank"
              rel="noreferrer"
              variant="body2"
            >
              間・強調・ささやきなどの演出タグ
            </Link>
            <Accordion variant="outlined" disableGutters>
              <AccordionSummary expandIcon={<span aria-hidden>▾</span>}>
                出力設定
              </AccordionSummary>
              <AccordionDetails>
                <Stack spacing={1}>
                  <TextField
                    select
                    label="生成方法"
                    value={stream ? "stream" : "batch"}
                    disabled={busy}
                    onChange={(event) =>
                      setStream(event.target.value === "stream")
                    }
                  >
                    <MenuItem value="batch">一括合成</MenuItem>
                    <MenuItem value="stream">ストリーミング再生</MenuItem>
                  </TextField>
                  <TextField
                    select
                    label="保存形式"
                    value={format}
                    disabled={busy}
                    onChange={(event) =>
                      setFormat(event.target.value as Format)
                    }
                  >
                    {Object.entries(formats).map(([key, value]) => (
                      <MenuItem value={key} key={key}>
                        {value.label}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    select
                    label="サンプリング周波数"
                    value={telephony ? 8000 : rate}
                    disabled={busy || telephony}
                    onChange={(event) =>
                      setRate(Number(event.target.value) as Rate)
                    }
                  >
                    {[24000, 16000, 8000].map((value) => (
                      <MenuItem value={value} key={value}>
                        {value / 1000} kHz
                      </MenuItem>
                    ))}
                  </TextField>
                </Stack>
              </AccordionDetails>
            </Accordion>
            <Button type="submit" variant="contained" disabled={busy || !valid}>
              音声を合成
            </Button>
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2, minWidth: 0 }}>
          <Stack spacing={1.5}>
            <Typography variant="h2">合成結果</Typography>
            {busy && <LinearProgress aria-label="クラウドで合成中" />}
            {(busy || playing) && (
              <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                <Typography role="status" variant="body2">
                  {playing && receiving
                    ? "生成した音声を再生中"
                    : "音声を合成中"}
                </Typography>
                <Button type="button" onClick={stop}>
                  停止
                </Button>
              </Stack>
            )}
            {preview && result && (
              <>
                {/* biome-ignore lint/a11y/useMediaCaption: The audio reads the transcript above. */}
                <audio
                  controls
                  src={preview}
                  aria-label="合成した音声"
                  style={{ width: "100%" }}
                  onPlay={() => {
                    if (playing) stop();
                  }}
                />
                <Button
                  component="a"
                  href={download ?? undefined}
                  download={result.download.name}
                  sx={{ alignSelf: "flex-start" }}
                >
                  音声を保存
                </Button>
              </>
            )}
            {!busy && !result && (
              <Typography variant="body2" color="text.secondary">
                合成した音声をここで再生できます。
              </Typography>
            )}
          </Stack>
        </Paper>
      </Box>
      {voicePicker !== null && (
        <VoiceLibrary
          model={model}
          onClose={() => setVoicePicker(null)}
          onSelect={(voice) => {
            updateSpeaker(voicePicker, { voice });
            setVoicePicker(null);
          }}
        />
      )}
    </Stack>
  );
}
