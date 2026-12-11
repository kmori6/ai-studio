import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { type SubmitEvent, useEffect, useRef, useState } from "react";
import { useObjectUrl } from "../../hooks/use-object-url";
import {
  audioBytes,
  type Model,
  synthesizeGemini,
  type Voice,
  type VoicePage,
  voiceApi,
} from "./cloud-api";
import { VoiceCreation } from "./voice-creation";

const studioVoices = [
  "Zephyr",
  "Puck",
  "Charon",
  "Kore",
  "Fenrir",
  "Leda",
  "Orus",
  "Aoede",
  "Callirrhoe",
  "Autonoe",
  "Enceladus",
  "Iapetus",
  "Umbriel",
  "Algieba",
  "Despina",
  "Erinome",
  "Algenib",
  "Rasalgethi",
  "Laomedeia",
  "Achernar",
  "Alnilam",
  "Schedar",
  "Gacrux",
  "Pulcherrima",
  "Achird",
  "Zubenelgenubi",
  "Vindemiatrix",
  "Sadachbia",
  "Sadaltager",
  "Sulafat",
];
const filters = [
  ["language_code", "言語コード", "ja-JP, en-US"],
  ["region_code", "地域コード", "JP, US"],
  ["accent", "アクセント", "American, British"],
  ["gender", "性別", "female, male, neutral"],
  ["pitch", "声の高さ", "low, medium, high"],
  ["persona", "人物像", "Narrator"],
  ["context", "用途", "Audiobook"],
] as const;

export function VoiceLibrary({
  model,
  onSelect,
  onClose,
}: {
  model: Model;
  onSelect: (voice: string) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"browse" | "create">("browse");
  const [prebuilt, setPrebuilt] = useState("Kore");
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [page, setPage] = useState<VoicePage>({});
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<File | null>(null);
  const previewUrl = useObjectUrl(preview);
  const [voice, setVoice] = useState<Voice | null>(null);
  const [remixBase, setRemixBase] = useState("");
  const [deleteVoice, setDeleteVoice] = useState<Voice | null>(null);
  const request = useRef<AbortController | null>(null);
  const pending = busy || creating;

  useEffect(() => () => request.current?.abort(), []);

  async function run(action: (signal: AbortSignal) => Promise<void>) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    try {
      await action(controller.signal);
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(
          cause instanceof Error
            ? cause.message
            : "音声ライブラリを操作できませんでした。",
        );
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function findVoices(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const searchParams = new URLSearchParams({ page_size: "24" });
    for (const [key, entry] of Object.entries(draft)) {
      const values = key === "search" ? [entry] : entry.split(",");
      for (const value of values.map((item) => item.trim()).filter(Boolean)) {
        searchParams.append(key, value);
      }
    }
    void run(async (signal) => {
      const queryString = searchParams.toString();
      const result = await voiceApi<VoicePage>(`?${queryString}`, { signal });
      setQuery(queryString);
      setPage(result);
      setSearched(true);
    });
  }

  function nextPage() {
    const searchParams = new URLSearchParams(query);
    if (!page.next_page_token) return;
    searchParams.set("page_token", page.next_page_token);
    void run(async (signal) => {
      const next = await voiceApi<VoicePage>(`?${searchParams}`, { signal });
      setPage({
        voices: [...(page.voices ?? []), ...(next.voices ?? [])],
        next_page_token: next.next_page_token,
      });
    });
  }

  function showVoice(item: Voice) {
    setVoice(item);
    setPreview(
      item.sample_audio?.data
        ? new File([audioBytes(item.sample_audio.data)], "voice-preview.wav", {
            type: "audio/wav",
          })
        : null,
    );
  }

  function audition(item: Voice) {
    const id = item.key ?? item.id;
    if (!id) return;
    void run(async (signal) => {
      setPreview(null);
      // Designed voices already have an audition WAV from the Voices API.
      const info =
        item.type === "prompted" && !item.sample_audio?.data
          ? await voiceApi<Voice>(`/${encodeURIComponent(id)}`, { signal })
          : item;
      showVoice(info);
      if (!info.sample_audio?.data) {
        const text = [info.language_code]
          .flat()
          .some((code) => code?.startsWith("ja"))
          ? "こんにちは。この音声で文章を読み上げます。"
          : "Hello. Here is a short sample of this voice.";
        const result = await synthesizeGemini(
          {
            model,
            speakers: [{ name: "Sample", voice: id }],
            turns: [{ speaker: 0, text, style: "" }],
            mime: "audio/wav",
            rate: 24000,
            stream: false,
          },
          signal,
          null,
          () => {},
        );
        setPreview(result.preview);
      }
    });
  }

  function remove() {
    const id = deleteVoice?.id;
    if (!id) return;
    void run(async (signal) => {
      await voiceApi(`/${encodeURIComponent(id)}`, {
        method: "DELETE",
        signal,
      });
      setDeleteVoice(null);
      setPage((value) => ({
        ...value,
        voices: value.voices?.filter((item) => item.id !== id),
      }));
      if (voice?.id === id) {
        setVoice(null);
        setPreview(null);
      }
    });
  }

  const voiceId = voice?.key ?? voice?.id;

  return (
    <Dialog
      open
      fullWidth
      maxWidth="md"
      onClose={pending ? undefined : onClose}
      aria-labelledby="gemini-voice-dialog"
    >
      <DialogTitle id="gemini-voice-dialog">Gemini 音声ライブラリ</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1.5}>
          <Tabs
            value={tab}
            aria-label="音声ライブラリの操作"
            onChange={(_, value) => {
              setTab(value);
              setError("");
            }}
          >
            <Tab label="声を探す" value="browse" disabled={pending} />
            <Tab label="声を作る" value="create" disabled={pending} />
          </Tabs>
          {pending && <LinearProgress aria-label="Gemini に接続中" />}
          {error && <Alert severity="error">{error}</Alert>}
          {tab === "browse" ? (
            <>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                <TextField
                  fullWidth
                  select
                  label="スタジオ音声"
                  value={prebuilt}
                  disabled={pending}
                  onChange={(event) => setPrebuilt(event.target.value)}
                >
                  {studioVoices.map((name) => (
                    <MenuItem key={name} value={name}>
                      {name}
                    </MenuItem>
                  ))}
                </TextField>
                <Button
                  type="button"
                  disabled={pending}
                  onClick={() => audition({ id: prebuilt, type: "prebuilt" })}
                >
                  試聴
                </Button>
                <Button
                  type="button"
                  variant="outlined"
                  disabled={pending}
                  sx={{ flexShrink: 0 }}
                  onClick={() => onSelect(prebuilt)}
                >
                  選択
                </Button>
              </Stack>
              <Stack component="form" spacing={1} onSubmit={findVoices}>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                  <TextField
                    label="検索"
                    fullWidth
                    value={draft.search ?? ""}
                    disabled={pending}
                    onChange={(event) =>
                      setDraft({ ...draft, search: event.target.value })
                    }
                  />
                  <TextField
                    label="音声の種類"
                    fullWidth
                    select
                    value={draft.type ?? ""}
                    disabled={pending}
                    onChange={(event) =>
                      setDraft({ ...draft, type: event.target.value })
                    }
                  >
                    <MenuItem value="">すべて</MenuItem>
                    <MenuItem value="prebuilt">既成</MenuItem>
                    <MenuItem value="prompted">設計・リミックス</MenuItem>
                    <MenuItem value="replicated">複製</MenuItem>
                  </TextField>
                  <Button
                    type="submit"
                    variant="outlined"
                    disabled={pending}
                    sx={{ flexShrink: 0 }}
                  >
                    検索する
                  </Button>
                </Stack>
                <Accordion variant="outlined" disableGutters>
                  <AccordionSummary expandIcon={<span aria-hidden>▾</span>}>
                    絞り込み
                  </AccordionSummary>
                  <AccordionDetails>
                    <Box
                      sx={{
                        display: "grid",
                        gridTemplateColumns: { sm: "1fr 1fr" },
                        gap: 1,
                      }}
                    >
                      {filters.map(([key, label, placeholder]) => (
                        <TextField
                          key={key}
                          label={label}
                          placeholder={placeholder}
                          value={draft[key] ?? ""}
                          disabled={pending}
                          onChange={(event) =>
                            setDraft({ ...draft, [key]: event.target.value })
                          }
                        />
                      ))}
                    </Box>
                  </AccordionDetails>
                </Accordion>
              </Stack>
              {searched && !page.voices?.length && (
                <Typography variant="body2">
                  該当する音声がありません。検索条件を変えてください。
                </Typography>
              )}
              {page.voices?.map(
                (item) =>
                  item.id && (
                    <Paper key={item.id} variant="outlined" sx={{ p: 1 }}>
                      <Typography variant="subtitle2">
                        {item.display_name || item.id}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {[
                          item.language_code,
                          item.accent,
                          item.gender,
                          item.pitch,
                        ]
                          .flat()
                          .filter(Boolean)
                          .join(" · ")}
                      </Typography>
                      {item.description && (
                        <Typography variant="body2">
                          {item.description}
                        </Typography>
                      )}
                      <Stack
                        direction="row"
                        spacing={0.5}
                        sx={{ flexWrap: "wrap" }}
                      >
                        <Button
                          size="small"
                          disabled={pending}
                          onClick={() => audition(item)}
                        >
                          試聴
                        </Button>
                        {item.type !== "replicated" && (
                          <Button
                            size="small"
                            disabled={pending}
                            onClick={() => {
                              setRemixBase(item.id ?? "");
                              setTab("create");
                            }}
                          >
                            リミックス
                          </Button>
                        )}
                        <Button
                          size="small"
                          disabled={pending}
                          onClick={() => {
                            if (item.id) onSelect(item.id);
                          }}
                        >
                          選択
                        </Button>
                        {item.type !== "prebuilt" &&
                          item.id.startsWith("voice_") && (
                            <Button
                              size="small"
                              color="error"
                              disabled={pending}
                              onClick={() => setDeleteVoice(item)}
                            >
                              削除
                            </Button>
                          )}
                      </Stack>
                    </Paper>
                  ),
              )}
              {page.next_page_token && (
                <Button type="button" disabled={pending} onClick={nextPage}>
                  さらに表示
                </Button>
              )}
            </>
          ) : (
            <VoiceCreation
              model={model}
              busy={creating}
              onBusy={setCreating}
              onCreated={showVoice}
              initialBase={remixBase}
            />
          )}
          {voice && voiceId && (
            <Paper variant="outlined" sx={{ p: 1.5 }}>
              <Stack spacing={1}>
                <Typography variant="subtitle2">
                  {voice.display_name || "選択中の音声"}
                </Typography>
                <TextField
                  label={voice.key ? "音声キー" : "音声 ID"}
                  value={voiceId}
                  slotProps={{ input: { readOnly: true } }}
                />
                {voice.expire_time && (
                  <Typography variant="body2">
                    有効期限{" "}
                    {new Date(voice.expire_time).toLocaleString("ja-JP")}
                  </Typography>
                )}
                {voice.prompted?.base_voice && (
                  <Typography variant="body2">
                    元の声 {voice.prompted.base_voice}
                  </Typography>
                )}
                {voice.prompted?.input && (
                  <Typography variant="body2">
                    {voice.prompted.input}
                  </Typography>
                )}
                {previewUrl && (
                  // biome-ignore lint/a11y/useMediaCaption: This is an audition of the selected voice and its sample.
                  <audio
                    controls
                    src={previewUrl}
                    aria-label="選択した声の試聴"
                    style={{ width: "100%" }}
                  />
                )}
                <Stack direction="row" spacing={1}>
                  {!previewUrl && (
                    <Button disabled={pending} onClick={() => audition(voice)}>
                      試聴
                    </Button>
                  )}
                  <Button
                    disabled={pending}
                    variant="outlined"
                    onClick={() => onSelect(voiceId)}
                  >
                    この声を使う
                  </Button>
                </Stack>
              </Stack>
            </Paper>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={pending}>
          閉じる
        </Button>
      </DialogActions>
      <Dialog
        open={deleteVoice !== null}
        onClose={pending ? undefined : () => setDeleteVoice(null)}
        aria-labelledby="delete-gemini-voice"
      >
        <DialogTitle id="delete-gemini-voice">保存済みの声を削除</DialogTitle>
        <DialogContent>
          {deleteVoice?.display_name || deleteVoice?.id} を Google
          プロジェクトから削除します。
        </DialogContent>
        <DialogActions>
          <Button disabled={pending} onClick={() => setDeleteVoice(null)}>
            キャンセル
          </Button>
          <Button disabled={pending} color="error" onClick={remove}>
            削除する
          </Button>
        </DialogActions>
      </Dialog>
    </Dialog>
  );
}
