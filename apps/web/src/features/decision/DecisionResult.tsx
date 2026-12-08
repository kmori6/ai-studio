import ChevronDown from "@mui/icons-material/ExpandMoreRounded";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  LinearProgress,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import type { Ref } from "react";
import { DetectionPreview } from "./DetectionPreview";
import { type DecisionResponse, isRecord } from "./decision-api";

export type CompletedDecision = {
  data: DecisionResponse;
  seconds: number;
  image: File | null;
};

function displayAnswer(answer: Record<string, unknown>) {
  if (typeof answer.score === "number") {
    const label = isRecord(answer.legend)
      ? answer.legend[String(answer.score)]
      : undefined;
    return typeof label === "string"
      ? `${label}（段階 ${answer.score}）`
      : `段階 ${answer.score}`;
  }
  if (Array.isArray(answer.choices)) {
    const choices = answer.choices.filter((value) => typeof value === "string");
    return choices.length ? choices.join("・") : "該当する選択肢はありません";
  }
  if (answer.type === "boxes" && typeof answer.count === "number") {
    return `${answer.count} 件${answer.at_least ? "以上" : ""}`;
  }
  if (answer.type === "box" && answer.box) return "位置を検出しました";
  if (answer.type === "number" && typeof answer.number === "number") {
    return typeof answer.unit === "string"
      ? `${answer.number} ${answer.unit}`
      : String(answer.number);
  }
  const value =
    answer.type === "date" ? answer.date : (answer.choice ?? answer.text);
  return typeof value === "string" && value
    ? value
    : "該当する値が見つかりませんでした";
}

function ResultDetails({ answer }: { answer: Record<string, unknown> }) {
  const interval = answer.interval;
  if (
    Array.isArray(interval) &&
    interval.length === 2 &&
    interval.every((value) => typeof value === "number")
  ) {
    return (
      <Typography variant="body2" color="text.secondary">
        推定範囲（P10〜P90）: {interval[0]} 〜 {interval[1]}
      </Typography>
    );
  }
  if (!isRecord(answer.probabilities)) return null;
  const legend = isRecord(answer.legend) ? answer.legend : {};
  return (
    <Box
      component="dl"
      sx={{
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr) auto",
        gap: 1,
        m: 0,
        color: "text.secondary",
        typography: "body2",
      }}
    >
      {Object.entries(answer.probabilities).map(([key, probability]) => {
        if (typeof probability !== "number") return null;
        const label = legend[key];
        return (
          <Box key={key} sx={{ display: "contents" }}>
            <Box component="dt" sx={{ overflowWrap: "anywhere" }}>
              {typeof label === "string" ? label : key}
            </Box>
            <Box component="dd" sx={{ m: 0, textAlign: "right" }}>
              {(probability * 100).toFixed(1)}%
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}

export function DecisionResult({
  pending,
  result,
  headingRef,
}: {
  pending: boolean;
  result: CompletedDecision | null;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const answer = result?.data.answers.decision;
  const probability = typeof answer?.noul === "number" ? answer.noul : null;

  return (
    <Paper
      component="section"
      variant="outlined"
      aria-labelledby="result-title"
      sx={{
        p: 2,
        minWidth: 0,
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <Stack
        direction="row"
        spacing={2}
        sx={{
          mb: 1.5,
          flexShrink: 0,
          alignItems: "baseline",
          justifyContent: "space-between",
        }}
      >
        <Typography
          component="h2"
          id="result-title"
          variant="h2"
          tabIndex={-1}
          ref={headingRef}
        >
          判定結果
        </Typography>
        {result && !pending && (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ flexShrink: 0 }}
          >
            {result.seconds.toFixed(1)} 秒
          </Typography>
        )}
      </Stack>
      <Box
        role="status"
        aria-live="polite"
        aria-atomic="true"
        sx={{ minHeight: 0, overflowY: { md: "auto" } }}
      >
        {pending ? (
          <Stack spacing={1.5} sx={{ py: 2 }}>
            <LinearProgress aria-label="判定中" />
            <Typography sx={{ fontWeight: 650 }}>判定しています…</Typography>
            <Typography color="text.secondary" variant="body2">
              初回はモデルの準備に時間がかかる場合があります。
            </Typography>
          </Stack>
        ) : answer && result ? (
          <Stack spacing={1.75}>
            {probability !== null ? (
              <Stack spacing={1.5}>
                <Typography
                  component="div"
                  sx={{ fontSize: "2rem", fontWeight: 720 }}
                >
                  {probability >= 0.5 ? "Yes" : "No"}
                </Typography>
                <Stack
                  direction="row"
                  spacing={1}
                  sx={{ justifyContent: "space-between" }}
                >
                  <Typography color="text.secondary" variant="body2">
                    Yes の確率
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {(probability * 100).toFixed(1)}%
                  </Typography>
                </Stack>
                <LinearProgress
                  aria-label="Yes の確率"
                  variant="determinate"
                  value={probability * 100}
                  sx={{ height: 6, borderRadius: 3 }}
                />
              </Stack>
            ) : (
              <Typography
                component="div"
                sx={{
                  fontSize: "1.25rem",
                  fontWeight: 650,
                  overflowWrap: "anywhere",
                }}
              >
                {displayAnswer(answer)}
              </Typography>
            )}
            <ResultDetails answer={answer} />
            {result.image && (
              <DetectionPreview file={result.image} answer={answer} />
            )}
            <Accordion
              variant="outlined"
              disableGutters
              sx={{ "&::before": { display: "none" } }}
            >
              <AccordionSummary
                id="result-json-header"
                aria-controls="result-json-panel"
                expandIcon={<ChevronDown sx={{ fontSize: 17 }} />}
              >
                詳細データ（JSON）
              </AccordionSummary>
              <AccordionDetails>
                <Box
                  component="pre"
                  sx={{
                    m: 0,
                    p: 1.5,
                    maxHeight: 270,
                    overflow: "auto",
                    bgcolor: "background.default",
                    borderRadius: 1,
                    whiteSpace: "pre-wrap",
                    overflowWrap: "anywhere",
                    fontSize: "0.8125rem",
                  }}
                >
                  {JSON.stringify(result.data, null, 2)}
                </Box>
              </AccordionDetails>
            </Accordion>
          </Stack>
        ) : (
          <Stack
            spacing={1}
            sx={{
              alignItems: "center",
              justifyContent: "center",
              textAlign: "center",
              minHeight: 140,
              px: 2,
              py: 3,
              bgcolor: "background.default",
              border: 1,
              borderColor: "divider",
              borderRadius: 1.5,
            }}
          >
            <Typography sx={{ fontWeight: 650 }}>
              結果はまだありません
            </Typography>
            <Typography variant="body2" color="text.secondary">
              入力を確認し、「判定する」を押してください。
            </Typography>
          </Stack>
        )}
      </Box>
    </Paper>
  );
}
