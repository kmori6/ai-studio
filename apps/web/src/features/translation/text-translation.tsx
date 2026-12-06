import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  CardContent,
  LinearProgress,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { checkResponse } from "../../lib/api";
import { submitOnEnter } from "../../lib/submit-on-enter";
import { japanese, textLanguages } from "./text-languages";

const maxCharacters = 4000;
type Language = (typeof textLanguages)[number];

export function TextTranslation({
  onPendingChange,
}: {
  onPendingChange: (pending: boolean) => void;
}) {
  const [source, setSource] = useState("");
  const [target, setTarget] = useState<Language | null>(japanese ?? null);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const active = useRef<AbortController | null>(null);

  useEffect(() => () => active.current?.abort(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current || !source.trim() || !target) return;
    const controller = new AbortController();
    active.current = controller;
    onPendingChange(true);
    setPending(true);
    setError("");
    setResult("");
    setCopyStatus("");

    try {
      const body = new FormData();
      body.set("text", source);
      body.set("target", target.name);
      const response = await checkResponse(
        await fetch("/api/translation/local/text", {
          method: "POST",
          body,
          signal: controller.signal,
        }),
      );
      const output = (await response.json()) as { translation: string };
      if (!controller.signal.aborted) setResult(output.translation);
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(
          cause instanceof Error ? cause.message : "翻訳できませんでした。",
        );
      }
    } finally {
      active.current = null;
      if (!controller.signal.aborted) {
        setPending(false);
        onPendingChange(false);
      }
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(result);
      setCopyStatus("コピーしました");
    } catch {
      setCopyStatus("訳文を選択してコピーしてください。");
    }
  }

  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: {
          xs: "minmax(0, 1fr)",
          md: "repeat(2, minmax(0, 1fr))",
        },
        gap: 1.5,
        alignItems: "start",
      }}
    >
      <Card component="form" onSubmit={(event) => void submit(event)}>
        <CardContent>
          <Stack spacing={1.5}>
            <Typography variant="h2">テキスト入力</Typography>
            <Autocomplete
              options={textLanguages}
              value={target}
              onChange={(_, next) => setTarget(next)}
              getOptionLabel={(option) => option.label}
              getOptionKey={(option) => option.code}
              size="small"
              disabled={pending}
              renderInput={(params) => (
                <TextField {...params} label="翻訳先の言語" />
              )}
            />
            <TextField
              label="原文"
              value={source}
              onChange={(event) => setSource(event.target.value)}
              onKeyDown={submitOnEnter}
              multiline
              minRows={4}
              maxRows={7}
              disabled={pending}
              slotProps={{ htmlInput: { maxLength: maxCharacters } }}
              helperText={`Enter で翻訳 · Shift+Enter で改行 · ${source.length.toLocaleString("ja-JP")} / 4,000 文字`}
            />
            {error && <Alert severity="error">{error}</Alert>}
            <Button
              type="submit"
              variant="contained"
              disabled={pending || !source.trim() || !target}
            >
              翻訳する
            </Button>
            {pending && <LinearProgress aria-label="テキストを翻訳中" />}
          </Stack>
        </CardContent>
      </Card>
      <Card>
        <CardContent>
          <Stack spacing={1.25}>
            <Stack
              direction="row"
              sx={{ alignItems: "center", justifyContent: "space-between" }}
            >
              <Typography variant="h2">訳文</Typography>
              <Button
                size="small"
                startIcon={<ContentCopyRoundedIcon />}
                disabled={!result}
                onClick={() => void copy()}
              >
                コピー
              </Button>
            </Stack>
            <Box
              aria-live="polite"
              sx={{
                maxHeight: { md: "49dvh" },
                overflowY: "auto",
                whiteSpace: "pre-wrap",
                overflowWrap: "anywhere",
              }}
            >
              {result || (
                <Typography variant="body2" color="text.secondary">
                  {pending
                    ? "ローカルモデルを準備して翻訳中"
                    : "原文を入力すると、ここに訳文が表示されます。"}
                </Typography>
              )}
            </Box>
            {copyStatus && (
              <Typography variant="caption" role="status">
                {copyStatus}
              </Typography>
            )}
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}
