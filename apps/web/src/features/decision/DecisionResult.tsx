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
import type { DecisionResponse } from "./decision-api";

export type CompletedDecision = {
  data: DecisionResponse;
  seconds: number;
};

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
            <Typography
              sx={{
                fontSize: "1.25rem",
                fontWeight: 650,
                overflowWrap: "anywhere",
              }}
            >
              {answer.selected.join("・") || "該当する選択肢はありません"}
            </Typography>
            <Box
              component="dl"
              sx={{
                display: "grid",
                gridTemplateColumns: "minmax(0, 1fr) auto",
                gap: 1,
                m: 0,
                typography: "body2",
              }}
            >
              {answer.probabilities.map(({ option, probability }) => (
                <Box key={option} sx={{ display: "contents" }}>
                  <Box component="dt" sx={{ overflowWrap: "anywhere" }}>
                    {option}
                  </Box>
                  <Box component="dd" sx={{ m: 0, textAlign: "right" }}>
                    {(probability * 100).toFixed(1)}%
                  </Box>
                </Box>
              ))}
            </Box>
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
