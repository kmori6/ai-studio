import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { checkResponse } from "../../lib/api";
import { isRecord } from "./decision-api";
import { type MediaActivity, MediaInput } from "./MediaInput";

const guide = {
  predicate: "条件が真である確率を返します。",
  choice: "候補から1つを選び、候補ごとの確率を返します。",
  score:
    "低い順に並べた評価段階について、各段階の確率と0始まりの加重平均を返します。",
};

type QuestionType = keyof typeof guide;
type InputType = "text" | "json" | "image";
type Answer =
  | { type: "predicate"; probability: number }
  | {
      type: "choice";
      choice: string | boolean;
      confidence: number;
      probabilities: { value: string | boolean; probability: number }[];
    }
  | {
      type: "score";
      score: number;
      confidence: number;
      probabilities: { label: string; probability: number }[];
    }
  | { type: "refusal" };
const percent = new Intl.NumberFormat("ja", {
  style: "percent",
  maximumFractionDigits: 1,
});

function values(criteria: string, max: number) {
  const options = criteria
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const separator = line.search(/[:：]/);
      return separator === -1
        ? { label: line, description: line }
        : {
            label: line.slice(0, separator).trim(),
            description: line.slice(separator + 1).trim(),
          };
    });
  if (
    options.length < 2 ||
    options.length > max ||
    options.some(({ label, description }) => !label || !description) ||
    new Set(options.map(({ label }) => label)).size !== options.length
  ) {
    throw new Error(`異なる候補を2〜${max}個、1行に1つ入力してください。`);
  }
  return options;
}

export function CloudDecision() {
  const [type, setType] = useState<QuestionType>("predicate");
  const [mode, setMode] = useState<InputType>("text");
  const [state, setState] = useState("");
  const [instructions, setInstructions] = useState("");
  const [criteria, setCriteria] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [activity, setActivity] = useState<MediaActivity>("idle");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [details, setDetails] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (request.current || activity !== "idle") return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setError("");
    setAnswer(null);
    setDetails("");
    try {
      if (!instructions.trim()) throw new Error("質問を入力してください。");
      if (mode === "image" ? !image : !state.trim()) {
        throw new Error(
          mode === "image"
            ? "判定する画像を選んでください。"
            : "判定する内容を入力してください。",
        );
      }
      if (mode === "json") {
        let data: unknown;
        try {
          data = JSON.parse(state);
        } catch {
          throw new Error("有効な JSON を入力してください。");
        }
        if (!isRecord(data) && !(Array.isArray(data) && data.every(isRecord))) {
          throw new Error(
            "JSON オブジェクト、またはオブジェクトの配列を入力してください。",
          );
        }
      }
      const spec = { type, instructions: instructions.trim() };
      const question =
        type === "choice"
          ? {
              ...spec,
              choices: values(criteria, 255).map(({ label, description }) => ({
                value: label,
                description,
              })),
            }
          : type === "score"
            ? { ...spec, levels: values(criteria, 10) }
            : spec;
      const body = new FormData();
      body.set("state", state);
      body.set("input_type", mode);
      body.set("question", JSON.stringify(question));
      if (mode === "image" && image) body.set("file", image);
      const response = await checkResponse(
        await fetch("/api/decision/cloud/decide", {
          method: "POST",
          body,
          signal: controller.signal,
        }),
      );
      const result = (await response.json()) as { answers: Answer[] };
      const first = result.answers?.[0];
      if (!first) throw new Error("判定結果を読み取れませんでした。");
      setAnswer(first);
      setDetails(JSON.stringify(result, null, 2));
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(
          cause instanceof Error ? cause.message : "判定できませんでした。",
        );
      }
    } finally {
      if (!controller.signal.aborted) setPending(false);
      request.current = null;
    }
  }

  return (
    <Box
      component="form"
      onSubmit={(event) => void submit(event)}
      sx={{
        display: "grid",
        minHeight: 0,
        gap: 1.5,
        gridTemplateColumns: {
          xs: "minmax(0, 1fr)",
          md: "repeat(2, minmax(0, 1fr))",
        },
        alignItems: "start",
      }}
    >
      <Paper
        variant="outlined"
        sx={{
          p: 2,
          maxHeight: { md: "calc(100dvh - 165px)" },
          overflow: "auto",
        }}
      >
        <Stack spacing={1.5}>
          <Typography variant="h2">入力と質問</Typography>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
            <TextField
              select
              fullWidth
              size="small"
              label="入力の種類"
              value={mode}
              disabled={pending || activity !== "idle"}
              onChange={(event) => {
                setMode(event.target.value as InputType);
                setState("");
              }}
            >
              <MenuItem value="text">テキスト</MenuItem>
              <MenuItem value="json">JSON</MenuItem>
              <MenuItem value="image">画像</MenuItem>
            </TextField>
            <TextField
              select
              fullWidth
              size="small"
              label="回答形式"
              value={type}
              disabled={pending}
              onChange={(event) => setType(event.target.value as QuestionType)}
            >
              <MenuItem value="predicate">Yes / No</MenuItem>
              <MenuItem value="choice">1つ選ぶ</MenuItem>
              <MenuItem value="score">段階で評価</MenuItem>
            </TextField>
          </Stack>
          {mode === "image" && (
            <MediaInput
              mode="image"
              file={image}
              activity={activity}
              disabled={pending}
              onFile={setImage}
              onActivity={setActivity}
              onError={setError}
            />
          )}
          <TextField
            label={
              mode === "image"
                ? "補足テキスト（任意）"
                : mode === "json"
                  ? "判定する JSON"
                  : "判定するテキスト"
            }
            size="small"
            value={state}
            onChange={(event) => setState(event.target.value)}
            multiline
            minRows={mode === "image" ? 1 : 2}
            maxRows={5}
            disabled={pending}
          />
          <TextField
            label="質問"
            size="small"
            value={instructions}
            onChange={(event) => setInstructions(event.target.value)}
            multiline
            maxRows={4}
            required
            disabled={pending}
            helperText={guide[type]}
          />
          {type !== "predicate" && (
            <TextField
              label={type === "score" ? "評価段階" : "候補"}
              size="small"
              value={criteria}
              onChange={(event) => setCriteria(event.target.value)}
              multiline
              minRows={2}
              maxRows={5}
              required
              disabled={pending}
              helperText={
                type === "score"
                  ? "低い順に2〜10段階。1行ごとに「段階名: 説明」。"
                  : "1行ごとに「候補名: 説明」。"
              }
            />
          )}
          {error && <Alert severity="error">{error}</Alert>}
          <Button
            type="submit"
            variant="contained"
            disabled={pending || activity !== "idle"}
          >
            {pending ? "判定しています…" : "判定する"}
          </Button>
          <Typography variant="caption" color="text.secondary">
            入力と質問を OpenAI に送信します。
          </Typography>
        </Stack>
      </Paper>
      <Paper
        variant="outlined"
        sx={{
          p: 2,
          maxHeight: { md: "calc(100dvh - 165px)" },
          overflow: "auto",
        }}
      >
        <Stack spacing={1.25} aria-live="polite">
          <Typography variant="h2">判定結果</Typography>
          {pending && <LinearProgress aria-label="判定中" />}
          {!pending && !answer && (
            <Typography variant="body2" color="text.secondary">
              判定すると回答と確率が表示されます。
            </Typography>
          )}
          {answer?.type === "refusal" && (
            <Alert severity="info">
              モデルはこの質問への回答を控えました。
            </Alert>
          )}
          {answer?.type === "predicate" && (
            <Typography>
              条件が真である確率　{percent.format(answer.probability)}
            </Typography>
          )}
          {(answer?.type === "choice" || answer?.type === "score") && (
            <>
              <Typography>
                {answer.type === "choice"
                  ? `選択　${answer.choice}`
                  : `評価　${answer.score.toFixed(2)}`}
                {" · 確信度　"}
                {percent.format(answer.confidence)}
              </Typography>
              {answer.probabilities.map((option) => {
                const label =
                  "label" in option ? option.label : String(option.value);
                return (
                  <Typography variant="body2" key={label}>
                    {label}　{percent.format(option.probability)}
                  </Typography>
                );
              })}
            </>
          )}
          {details && (
            <Accordion disableGutters variant="outlined">
              <AccordionSummary expandIcon={<span aria-hidden="true">⌄</span>}>
                レスポンス JSON
              </AccordionSummary>
              <AccordionDetails>
                <Box
                  component="pre"
                  sx={{ m: 0, overflowX: "auto", fontSize: "0.78rem" }}
                >
                  {details}
                </Box>
              </AccordionDetails>
            </Accordion>
          )}
        </Stack>
      </Paper>
    </Box>
  );
}
