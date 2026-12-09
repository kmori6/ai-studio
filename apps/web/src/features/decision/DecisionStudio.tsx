import FileText from "@mui/icons-material/DescriptionOutlined";
import ChevronDown from "@mui/icons-material/ExpandMoreRounded";
import Image from "@mui/icons-material/ImageOutlined";
import Mic from "@mui/icons-material/MicRounded";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  CircularProgress,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { DecisionOptions } from "./DecisionOptions";
import { type CompletedDecision, DecisionResult } from "./DecisionResult";
import { buildQuestion, requestDecision } from "./decision-api";
import {
  type DecisionSettings,
  decisionSettings,
  type Example,
  type FormatId,
  formats,
  type InputMode,
} from "./decision-formats";
import { type MediaActivity, MediaInput } from "./MediaInput";

const modes = [
  { id: "text", label: "テキスト", Icon: FileText },
  { id: "audio", label: "音声", Icon: Mic },
  { id: "image", label: "画像", Icon: Image },
] as const;
type DecisionInput = {
  mode: InputMode;
  state: string;
  question: string;
  settings: DecisionSettings;
  file: File | null;
};

export function DecisionStudio() {
  const [mode, setMode] = useState<InputMode>("text");
  const [state, setState] = useState("");
  const [question, setQuestion] = useState("");
  const [format, setFormat] = useState<FormatId>("predicate");
  const [settings, setSettings] = useState(decisionSettings);
  const [file, setFile] = useState<File | null>(null);
  const [activity, setActivity] = useState<MediaActivity>("idle");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<CompletedDecision | null>(null);

  const loadedExample = useRef<DecisionInput | null>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!result || !resultHeading.current) return;
    resultHeading.current.focus({ preventScroll: true });
    const heading = resultHeading.current.getBoundingClientRect();
    if (heading.top < 0 || heading.bottom > window.innerHeight - 120) {
      resultHeading.current.scrollIntoView({ block: "center" });
    }
  }, [result]);

  function changeMode(next: InputMode) {
    if (mode === next) return;
    setMode(next);
    setState("");
    setQuestion("");
    if (loadedExample.current?.settings === settings) {
      setSettings(decisionSettings());
    }
    loadedExample.current = null;
    setFile(null);
    setActivity("idle");
    setResult(null);
    setError("");
  }

  function changeFormat(next: FormatId) {
    if (format === next) return;
    const previousExample = loadedExample.current;
    if (previousExample) {
      if (state === previousExample.state) setState("");
      if (question === previousExample.question) setQuestion("");
      if (file === previousExample.file) setFile(null);
      loadedExample.current = null;
    }
    setFormat(next);
    setSettings({
      ...decisionSettings(),
      criteria:
        next !== "predicate" &&
        format !== "predicate" &&
        settings.criteria !== previousExample?.settings.criteria
          ? settings.criteria
          : "",
      rules:
        settings.rules !== previousExample?.settings.rules
          ? settings.rules
          : "",
      context:
        settings.context !== previousExample?.settings.context
          ? settings.context
          : "",
    });
    setResult(null);
    setError("");
  }

  const selected = formats[format];
  const example: Example = selected.example;

  async function execute(input: DecisionInput, sampleFile?: Example["file"]) {
    if (pending || activity !== "idle") return;
    setError("");
    setResult(null);

    try {
      if (input.mode === "text" && !input.state.trim()) {
        throw new Error("判定するテキストを入力してください。");
      }
      if (input.mode !== "text" && !input.file && !sampleFile) {
        throw new Error(
          input.mode === "audio"
            ? "音声を録音するか、音声ファイルを選んでください。"
            : "画像を撮影するか、画像ファイルを選んでください。",
        );
      }

      const spec = buildQuestion(format, input.question, input.settings);
      setPending(true);
      let attachment = input.file;
      if (sampleFile) {
        const response = await fetch(
          `${import.meta.env.BASE_URL}decision/${sampleFile.name}`,
        );
        if (!response.ok)
          throw new Error("サンプルを読み込めません。もう一度試してください。");
        attachment = new File([await response.blob()], sampleFile.name, {
          type: sampleFile.mime,
        });
        loadedExample.current = { ...input, file: attachment };
        setFile(attachment);
      }
      const began = performance.now();
      const data = await requestDecision(input.state, spec, attachment);
      setResult({
        data,
        seconds: (performance.now() - began) / 1000,
      });
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "判定に失敗しました。もう一度試してください。",
      );
    } finally {
      setPending(false);
    }
  }

  function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void execute({ mode, state, question, settings, file });
  }

  function runExample() {
    if (pending || activity !== "idle") return;
    const input: DecisionInput = {
      mode: example.file?.mode ?? "text",
      state: example.state ?? "",
      question: example.question,
      settings: decisionSettings(example),
      file: null,
    };
    loadedExample.current = input;
    setMode(input.mode);
    setState(input.state);
    setQuestion(input.question);
    setSettings(input.settings);
    setFile(null);
    void execute(input, example.file);
  }

  return (
    <Box
      component="form"
      noValidate
      onSubmit={run}
      aria-labelledby="input-title"
      sx={{
        display: "grid",
        gridTemplateColumns: {
          xs: "minmax(0, 1fr)",
          md: "minmax(0, 0.9fr) minmax(0, 1.25fr) minmax(0, 0.95fr)",
        },
        gridTemplateRows: { md: "minmax(0, 1fr)" },
        flex: "1 1 auto",
        minHeight: 0,
        gap: { xs: 2, md: 1.5 },
        alignItems: "start",
        "& > section": { maxHeight: { md: "100%" } },
      }}
    >
      <Paper
        component="section"
        variant="outlined"
        aria-labelledby="format-title"
        sx={{
          p: 2,
          minWidth: 0,
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <Typography id="format-title" variant="h2" sx={{ mb: 1.5 }}>
          回答形式と例
        </Typography>
        <Stack
          spacing={1.5}
          sx={{ minHeight: 0, overflowY: { md: "auto" }, pt: 0.75, px: 0.25 }}
        >
          <TextField
            id="answer-format"
            label="回答形式"
            select
            size="small"
            slotProps={{ select: { native: true } }}
            fullWidth
            value={format}
            disabled={pending || activity !== "idle"}
            helperText="質問はテキストで1件ずつ入力します。"
            onChange={(event) => {
              const next = event.target.value;
              if (!Object.hasOwn(formats, next)) return;
              changeFormat(next as FormatId);
            }}
          >
            {Object.entries(formats).map(([value, item]) => (
              <option key={value} value={value}>
                {item.label}
              </option>
            ))}
          </TextField>
          <Typography variant="body2" color="text.secondary">
            {selected.guide}
          </Typography>
          <Box
            sx={{
              p: 1.5,
              bgcolor: "background.default",
              border: 1,
              borderColor: "divider",
              borderRadius: 1,
            }}
          >
            <Typography variant="body2" sx={{ fontWeight: 650 }}>
              例: {example.title}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              結果の目安: {example.expected}
            </Typography>
            {example.file && (
              <Typography variant="body2" color="text.secondary">
                {example.file.mode === "audio" ? "音声の素材" : "画像の素材"}:{" "}
                {example.file.name}
              </Typography>
            )}
            <Button
              type="button"
              size="small"
              onClick={runExample}
              disabled={pending || activity !== "idle"}
              sx={{ mt: 0.5 }}
            >
              この例を実行
            </Button>
            <Typography
              variant="caption"
              component="div"
              color="text.secondary"
            >
              現在の入力を例に置き換えて判定します。
            </Typography>
          </Box>
        </Stack>
      </Paper>

      <Paper
        component="section"
        variant="outlined"
        aria-labelledby="input-title"
        sx={{
          p: 2,
          minWidth: 0,
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <Typography id="input-title" variant="h2" sx={{ mb: 1.25 }}>
          入力と質問
        </Typography>
        <Stack
          spacing={1.5}
          sx={{ minHeight: 0, overflowY: { md: "auto" }, px: 0.25, pb: 0.25 }}
        >
          <Tabs
            value={mode}
            onChange={(_, next: InputMode) => changeMode(next)}
            variant="fullWidth"
            aria-label="入力の種類"
            sx={{
              borderBottom: 1,
              borderColor: "divider",
              minHeight: 40,
              "& .MuiTab-root": { minHeight: 40, minWidth: 0, px: 0.75 },
            }}
          >
            {modes.map(({ id, label, Icon }) => (
              <Tab
                key={id}
                value={id}
                id={`mode-tab-${id}`}
                aria-controls={`mode-panel-${id}`}
                label={label}
                icon={<Icon sx={{ fontSize: 17 }} aria-hidden="true" />}
                iconPosition="start"
                disabled={pending || activity === "recording"}
              />
            ))}
          </Tabs>
          {modes.map(({ id }) => (
            <Box
              key={id}
              hidden={id !== mode}
              id={`mode-panel-${id}`}
              role="tabpanel"
              aria-labelledby={`mode-tab-${id}`}
            >
              {id === mode &&
                (mode === "text" ? (
                  <TextField
                    id="decision-state"
                    label="判定するテキスト"
                    placeholder="判定に使う文章を入力"
                    size="small"
                    multiline
                    minRows={3}
                    maxRows={10}
                    fullWidth
                    value={state}
                    onChange={(event) => setState(event.target.value)}
                    disabled={pending}
                  />
                ) : (
                  <Stack spacing={1}>
                    <MediaInput
                      key={mode}
                      mode={mode}
                      file={file}
                      activity={activity}
                      disabled={pending}
                      onFile={setFile}
                      onActivity={setActivity}
                      onError={setError}
                    />
                    <Accordion
                      disableGutters
                      variant="outlined"
                      sx={{
                        "&::before": { display: "none" },
                        "& .MuiAccordionSummary-root": { minHeight: 40 },
                      }}
                    >
                      <AccordionSummary
                        id="extra-text-header"
                        aria-controls="extra-text-panel"
                        expandIcon={<ChevronDown sx={{ fontSize: 17 }} />}
                      >
                        補足テキストを追加する
                      </AccordionSummary>
                      <AccordionDetails>
                        <TextField
                          id="extra-state"
                          label="補足テキスト"
                          size="small"
                          multiline
                          minRows={2}
                          fullWidth
                          value={state}
                          onChange={(event) => setState(event.target.value)}
                          disabled={pending}
                        />
                      </AccordionDetails>
                    </Accordion>
                  </Stack>
                ))}
            </Box>
          ))}

          <TextField
            id="decision-question"
            slotProps={{ htmlInput: { maxLength: 1000 } }}
            label="質問"
            placeholder="素材について質問を入力"
            size="small"
            multiline
            minRows={1}
            maxRows={6}
            fullWidth
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            disabled={pending}
            required
          />
          <DecisionOptions
            format={format}
            settings={settings}
            disabled={pending}
            onChange={setSettings}
          />
        </Stack>
        <Stack spacing={1.25} sx={{ mt: 1.75, flexShrink: 0 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <Button
            type="submit"
            variant="contained"
            fullWidth
            disabled={pending || activity !== "idle"}
            startIcon={
              pending ? (
                <CircularProgress sx={{ fontSize: 16 }} color="inherit" />
              ) : undefined
            }
          >
            {pending ? "判定しています…" : "判定する"}
          </Button>
        </Stack>
      </Paper>

      <DecisionResult
        pending={pending}
        result={result}
        headingRef={resultHeading}
      />
    </Box>
  );
}
