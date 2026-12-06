import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  LinearProgress,
  Link,
  MenuItem,
  Stack,
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useEffect, useRef, useState } from "react";
import {
  type Dimension,
  type EmbeddingInput,
  encode,
  hasInput,
  mediaKinds,
  type Purpose,
  purposes,
  sizes,
} from "./api";
import {
  type Comparison,
  ComparisonResult,
  type NamedEmbedding,
  type Slot,
  slots,
} from "./comparison";
import { MediaInput } from "./media-input";
import {
  type Candidate,
  type Query,
  SearchResults,
  VectorResult,
} from "./results";

const maxCandidates = 16;

function inputLabel(input: EmbeddingInput) {
  const text = input.text.trim().replace(/\s+/g, " ");
  if (text) return text.length > 70 ? `${text.slice(0, 70)}…` : text;
  for (const kind of mediaKinds) {
    const file = input[kind];
    if (file) return file.name;
  }
  return "";
}

type Mode = "vector" | "compare" | "search";
type Operation = "encode" | "compare" | "add" | "search";

export function EmbeddingPage() {
  const request = useRef<AbortController | null>(null);
  const [mode, setMode] = useState<Mode>("vector");
  const [input, setInput] = useState<EmbeddingInput>({ text: "" });
  const [dimensions, setDimensions] = useState<Dimension>(768);
  const [purpose, setPurpose] = useState<Purpose>("plain");
  const [result, setResult] = useState<NamedEmbedding | null>(null);
  const [comparison, setComparison] = useState<Comparison>({});
  const [slot, setSlot] = useState<Slot>("A");
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [query, setQuery] = useState<Query | null>(null);
  const [operation, setOperation] = useState<Operation | null>(null);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => () => request.current?.abort(), []);

  const canSubmit = hasInput(input) && !operation && !recording;

  function setOperand(target: Slot, value: NamedEmbedding) {
    setComparison((previous) => ({ ...previous, [target]: value }));
    setSlot(target === "B" && !comparison.A ? "A" : "B");
  }

  async function run(action: Operation) {
    if (!canSubmit || request.current) return;
    if (action === "search" && !candidates.length) return;
    if (action === "add" && candidates.length >= maxCandidates) return;

    const controller = new AbortController();
    request.current = controller;
    setError("");
    setOperation(action);
    if (action === "encode") setResult(null);
    try {
      const useVectorSettings = action === "encode" || action === "compare";
      const value = await encode(
        input,
        useVectorSettings ? dimensions : 768,
        useVectorSettings
          ? purpose
          : action === "search"
            ? "query"
            : "document",
        controller.signal,
      );
      if (controller.signal.aborted) return;
      const label = inputLabel(input);
      if (action === "add") {
        setCandidates((previous) => [
          ...previous,
          { id: crypto.randomUUID(), label, input, vector: value.vector },
        ]);
      } else if (action === "search") {
        setQuery({ label, vector: value.vector });
      } else if (action === "compare") {
        setOperand(slot, { ...value, label });
      } else {
        setResult({ ...value, label });
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(
          cause instanceof Error
            ? cause.message
            : "埋め込みを生成できませんでした。",
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        request.current = null;
        setOperation(null);
      }
    }
  }

  function remove(id: string) {
    setCandidates((previous) =>
      previous.filter((candidate) => candidate.id !== id),
    );
    if (candidates.length === 1) setQuery(null);
  }

  const vectorMode = mode === "vector";
  const compareMode = mode === "compare";
  const searchMode = mode === "search";
  const busy = Boolean(operation);

  return (
    <Stack spacing={1.5} sx={{ height: { md: "100%" }, minHeight: 0 }}>
      <Box sx={{ flexShrink: 0 }}>
        <Typography variant="h1">埋め込み</Typography>
        <Link
          href="https://huggingface.co/google/embeddinggemma-2"
          target="_blank"
          rel="noreferrer"
          underline="hover"
          variant="body2"
        >
          EmbeddingGemma 2
        </Link>
      </Box>
      <Tabs
        value={mode}
        onChange={(_, next: Mode) => {
          setMode(next);
          setError("");
        }}
        aria-label="埋め込みモード"
        sx={{ flexShrink: 0 }}
      >
        <Tab
          value="vector"
          label="ベクトル生成"
          disabled={busy || recording}
          id="embedding-vector"
          aria-controls="embedding-panel"
        />
        <Tab
          value="compare"
          label="類似度比較"
          disabled={busy || recording}
          id="embedding-compare"
          aria-controls="embedding-panel"
        />
        <Tab
          value="search"
          label="類似検索"
          disabled={busy || recording}
          id="embedding-search"
          aria-controls="embedding-panel"
        />
      </Tabs>
      <Box
        id="embedding-panel"
        role="tabpanel"
        aria-labelledby={`embedding-${mode}`}
        sx={{
          display: "grid",
          gridTemplateColumns: { md: "repeat(2, minmax(0, 1fr))" },
          gap: 1.5,
          flex: 1,
          minHeight: 0,
          alignItems: "start",
        }}
      >
        <Card
          component="form"
          onSubmit={(event) => {
            event.preventDefault();
            void run(
              vectorMode ? "encode" : compareMode ? "compare" : "search",
            );
          }}
          sx={{ maxHeight: { md: "100%" }, overflowY: { md: "auto" } }}
        >
          <CardContent>
            <Stack spacing={1.25}>
              <Typography variant="h2">入力</Typography>
              <MediaInput
                input={input}
                busy={busy}
                onChange={setInput}
                onRecording={setRecording}
              />
              {!searchMode && (
                <Stack
                  direction="row"
                  useFlexGap
                  sx={{ gap: 1, flexWrap: "wrap" }}
                >
                  <TextField
                    select
                    size="small"
                    label="次元数"
                    value={dimensions}
                    disabled={busy || recording}
                    sx={{ minWidth: 98 }}
                    onChange={(event) => {
                      const value = sizes.find(
                        (size) => size === Number(event.target.value),
                      );
                      if (value) setDimensions(value);
                    }}
                  >
                    {sizes.map((size) => (
                      <MenuItem key={size} value={size}>
                        {size}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    select
                    size="small"
                    label="用途"
                    value={purpose}
                    disabled={busy || recording}
                    sx={{ minWidth: 136 }}
                    onChange={(event) => {
                      const value = event.target.value;
                      if (value in purposes) setPurpose(value as Purpose);
                    }}
                  >
                    {Object.entries(purposes).map(([key, label]) => (
                      <MenuItem key={key} value={key}>
                        {label}
                      </MenuItem>
                    ))}
                  </TextField>
                </Stack>
              )}
              <Stack
                direction="row"
                useFlexGap
                sx={{ gap: 1, flexWrap: "wrap" }}
              >
                {searchMode && (
                  <Button
                    type="button"
                    variant="outlined"
                    disabled={!canSubmit || candidates.length >= maxCandidates}
                    onClick={() => void run("add")}
                  >
                    検索候補に追加
                  </Button>
                )}
                {compareMode && (
                  <ToggleButtonGroup
                    size="small"
                    exclusive
                    value={slot}
                    aria-label="比較先のベクトル"
                    disabled={busy || recording}
                    onChange={(_, next: Slot | null) => {
                      if (next) setSlot(next);
                    }}
                  >
                    {slots.map((target) => (
                      <ToggleButton
                        key={target}
                        value={target}
                        aria-label={`ベクトル ${target} に設定`}
                      >
                        {target}
                      </ToggleButton>
                    ))}
                  </ToggleButtonGroup>
                )}
                <Button
                  type="submit"
                  variant="contained"
                  disabled={!canSubmit || (searchMode && !candidates.length)}
                >
                  {vectorMode
                    ? "埋め込む"
                    : compareMode
                      ? `${slot} に埋め込む`
                      : "この入力で検索"}
                </Button>
              </Stack>
              {busy && (
                <Stack role="status" spacing={0.5}>
                  <Typography variant="body2">
                    ローカルモデルで計算中
                  </Typography>
                  <LinearProgress aria-label="埋め込みを計算中" />
                </Stack>
              )}
              {error && <Alert severity="error">{error}</Alert>}
            </Stack>
          </CardContent>
        </Card>
        <Card sx={{ maxHeight: { md: "100%" }, overflowY: { md: "auto" } }}>
          <CardContent>
            <Stack spacing={1.25}>
              <Typography variant="h2">
                {vectorMode
                  ? "ベクトル"
                  : compareMode
                    ? "比較結果"
                    : `検索候補 ${candidates.length} / ${maxCandidates}`}
              </Typography>
              {vectorMode ? (
                <VectorResult
                  value={result}
                  compareDisabled={busy || recording}
                  onCompare={(target) => {
                    if (!result) return;
                    setOperand(target, result);
                    setDimensions(result.dimensions);
                    setPurpose(result.purpose);
                    setMode("compare");
                    setError("");
                  }}
                />
              ) : compareMode ? (
                <ComparisonResult
                  values={comparison}
                  busy={busy}
                  onRemove={(target) => {
                    setComparison((previous) => ({
                      ...previous,
                      [target]: undefined,
                    }));
                    setSlot(target);
                  }}
                />
              ) : (
                <SearchResults
                  candidates={candidates}
                  query={query}
                  onRemove={remove}
                  busy={busy}
                />
              )}
            </Stack>
          </CardContent>
        </Card>
      </Box>
    </Stack>
  );
}
