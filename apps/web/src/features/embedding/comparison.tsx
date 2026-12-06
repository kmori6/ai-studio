import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import {
  Alert,
  Box,
  IconButton,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import { type Embedding, purposes } from "./api";
import { cosineSimilarity } from "./similarity";

export const slots = ["A", "B"] as const;
export type Slot = (typeof slots)[number];
export type NamedEmbedding = Embedding & { label: string };
export type Comparison = Partial<Record<Slot, NamedEmbedding>>;

export function ComparisonResult({
  values,
  busy,
  onRemove,
}: {
  values: Comparison;
  busy: boolean;
  onRemove: (slot: Slot) => void;
}) {
  const { A, B } = values;
  const score = A && B ? cosineSimilarity(A.vector, B.vector) : undefined;

  return (
    <Stack spacing={1.5}>
      {slots.map((slot) => {
        const value = values[slot];
        return (
          <Paper key={slot} variant="outlined" sx={{ p: 1.25 }}>
            <Stack direction="row" sx={{ alignItems: "flex-start", gap: 1 }}>
              <Stack spacing={0.25} sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="h2">ベクトル {slot}</Typography>
                {value ? (
                  <>
                    <Typography
                      variant="body2"
                      sx={{ overflowWrap: "anywhere" }}
                    >
                      {value.label}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {value.dimensions} 次元 · {purposes[value.purpose]}
                    </Typography>
                  </>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    未設定
                  </Typography>
                )}
              </Stack>
              {value && (
                <IconButton
                  size="small"
                  disabled={busy}
                  onClick={() => onRemove(slot)}
                  aria-label={`ベクトル ${slot} を取り外す`}
                >
                  <CloseRoundedIcon fontSize="small" />
                </IconButton>
              )}
            </Stack>
          </Paper>
        );
      })}
      {A && B ? (
        score !== undefined ? (
          <Stack spacing={0.75}>
            <Typography
              role="status"
              sx={{ fontVariantNumeric: "tabular-nums" }}
            >
              コサイン類似度 <strong>{score.toFixed(4)}</strong>
            </Typography>
            <Box aria-hidden="true" sx={{ px: 0.5 }}>
              <Box
                sx={{
                  position: "relative",
                  height: 6,
                  borderRadius: 1,
                  bgcolor: "divider",
                }}
              >
                <Box
                  sx={{
                    position: "absolute",
                    left: "50%",
                    top: -2,
                    bottom: -2,
                    width: "1px",
                    bgcolor: "text.secondary",
                  }}
                />
                <Box
                  sx={{
                    position: "absolute",
                    left: `${(score + 1) * 50}%`,
                    top: "50%",
                    transform: "translate(-50%, -50%)",
                    width: 12,
                    height: 12,
                    bgcolor: "primary.main",
                    borderRadius: "50%",
                  }}
                />
              </Box>
              <Stack
                direction="row"
                sx={{ justifyContent: "space-between", pt: 0.25 }}
              >
                <Typography variant="caption" color="text.secondary">
                  −1
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  0
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  1
                </Typography>
              </Stack>
            </Box>
            <Typography variant="caption" color="text.secondary">
              1 に近いほど、2つのベクトルは同じ方向を向いています。
            </Typography>
          </Stack>
        ) : (
          <Alert severity="info">
            {A.dimensions !== B.dimensions
              ? "A と B を同じ次元数で埋め込むと比較できます。"
              : "コサイン類似度を計算できませんでした。別の入力をお試しください。"}
          </Alert>
        )
      ) : (
        <Typography variant="body2" color="text.secondary">
          A と B の両方を設定すると類似度が表示されます。
        </Typography>
      )}
    </Stack>
  );
}
