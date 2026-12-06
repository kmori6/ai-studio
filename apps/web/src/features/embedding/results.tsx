import ContentCopyOutlinedIcon from "@mui/icons-material/ContentCopyOutlined";
import DeleteOutlineOutlinedIcon from "@mui/icons-material/DeleteOutlineOutlined";
import { Box, Button, IconButton, Stack, Typography } from "@mui/material";
import { useState } from "react";
import { useObjectUrl } from "../../hooks/use-object-url";
import {
  type Embedding,
  type EmbeddingInput,
  type MediaKind,
  mediaKinds,
  modalityLabels,
  purposes,
} from "./api";
import { type Slot, slots } from "./comparison";
import { cosineSimilarity } from "./similarity";

export type Candidate = {
  id: string;
  label: string;
  input: EmbeddingInput;
  vector: number[];
};
export type Query = { label: string; vector: number[] };

export function VectorResult({
  value,
  compareDisabled,
  onCompare,
}: {
  value: Embedding | null;
  compareDisabled: boolean;
  onCompare: (slot: Slot) => void;
}) {
  const [copy, setCopy] = useState<{ vector: number[]; message: string }>();
  if (!value) {
    return (
      <Typography variant="body2" color="text.secondary">
        入力を埋め込むと、ベクトルをここで確認できます。
      </Typography>
    );
  }

  const bins = value.vector.slice(0, 64);
  const extent = Math.max(...bins.map(Math.abs), 0.000001);
  const numbers = JSON.stringify(value.vector);
  return (
    <Stack spacing={1}>
      <Stack
        direction="row"
        useFlexGap
        sx={{
          gap: 1,
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
        }}
      >
        <Typography variant="body2">
          {value.dimensions} 次元 · {value.tokens.toLocaleString("ja-JP")}{" "}
          トークン · {purposes[value.purpose]}
        </Typography>
        <Button
          size="small"
          startIcon={<ContentCopyOutlinedIcon />}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(numbers);
              setCopy({ vector: value.vector, message: "コピーしました" });
            } catch {
              setCopy({
                vector: value.vector,
                message: "数値を選択してコピーしてください。",
              });
            }
          }}
        >
          JSON をコピー
        </Button>
      </Stack>
      <Typography variant="caption" color="text.secondary">
        先頭64要素
      </Typography>
      <Box
        role="img"
        aria-label="先頭64要素の正負と大きさ"
        sx={{
          height: 76,
          display: "flex",
          position: "relative",
          gap: "2px",
          px: 0.5,
          backgroundColor: "background.default",
          borderRadius: 1,
          "&::before": {
            content: '""',
            position: "absolute",
            left: 0,
            right: 0,
            top: "50%",
            borderTop: 1,
            borderColor: "divider",
          },
        }}
      >
        {bins.map((value, index) => {
          const height = Math.abs(value / extent) * 46;
          return (
            <Box
              // biome-ignore lint/suspicious/noArrayIndexKey: Each position denotes a fixed vector dimension.
              key={`dimension-${index + 1}`}
              sx={{ flex: "1 1 0", minWidth: 0, position: "relative" }}
              title={`${index + 1}: ${value.toFixed(6)}`}
            >
              <Box
                sx={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  height: `${height}%`,
                  ...(value >= 0 ? { bottom: "50%" } : { top: "50%" }),
                  bgcolor: value >= 0 ? "primary.main" : "secondary.main",
                  borderRadius: 0.25,
                }}
              />
            </Box>
          );
        })}
      </Box>
      {copy?.vector === value.vector && (
        <Typography variant="caption" role="status">
          {copy.message}
        </Typography>
      )}
      <Box
        component="pre"
        aria-label="埋め込みベクトルの全要素"
        tabIndex={0}
        sx={{
          m: 0,
          p: 1,
          maxHeight: 170,
          overflow: "auto",
          whiteSpace: "pre-wrap",
          overflowWrap: "anywhere",
          bgcolor: "background.default",
          borderRadius: 1,
          fontSize: "0.75rem",
        }}
      >
        {numbers}
      </Box>
      <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: "wrap" }}>
        {slots.map((slot) => (
          <Button
            key={slot}
            variant="outlined"
            size="small"
            disabled={compareDisabled}
            onClick={() => onCompare(slot)}
          >
            比較の {slot} に使う
          </Button>
        ))}
      </Stack>
    </Stack>
  );
}

function MediaPreview({ kind, file }: { kind: MediaKind; file: File }) {
  const url = useObjectUrl(file);
  if (!url) return null;
  const style = {
    maxWidth: "100%",
    maxHeight: 86,
    display: "block",
    borderRadius: 4,
  };
  if (kind === "image") return <img src={url} alt={file.name} style={style} />;
  if (kind === "audio") {
    return (
      // biome-ignore lint/a11y/useMediaCaption: Previews audio supplied by the user.
      <audio
        src={url}
        controls
        preload="none"
        aria-label={file.name}
        style={style}
      />
    );
  }
  return (
    // biome-ignore lint/a11y/useMediaCaption: Previews video supplied by the user.
    <video
      src={url}
      controls
      preload="metadata"
      aria-label={file.name}
      style={style}
    />
  );
}

export function SearchResults({
  candidates,
  query,
  onRemove,
  busy,
}: {
  candidates: Candidate[];
  query: Query | null;
  onRemove: (id: string) => void;
  busy: boolean;
}) {
  if (!candidates.length) {
    return (
      <Typography variant="body2" color="text.secondary">
        入力を「検索候補に追加」してから、別の入力で検索してください。
      </Typography>
    );
  }

  const ranked = candidates.map((candidate) => ({
    candidate,
    score: query ? cosineSimilarity(candidate.vector, query.vector) : undefined,
  }));
  if (query)
    ranked.sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity));

  return (
    <Stack spacing={1.25}>
      {query && (
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ overflowWrap: "anywhere" }}
        >
          「{query.label}」とのコサイン類似度（−1〜1）
        </Typography>
      )}
      {ranked.map(({ candidate, score }) => (
        <Box
          key={candidate.id}
          sx={{ p: 1, border: 1, borderColor: "divider", borderRadius: 1 }}
        >
          <Stack direction="row" sx={{ alignItems: "flex-start", gap: 1 }}>
            <Stack sx={{ minWidth: 0, flex: 1 }}>
              <Typography variant="h2" sx={{ overflowWrap: "anywhere" }}>
                {candidate.label}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {[
                  ...(candidate.input.text.trim() ? ["テキスト"] : []),
                  ...mediaKinds
                    .filter((kind) => candidate.input[kind])
                    .map((kind) => modalityLabels[kind]),
                ].join(" · ")}
              </Typography>
            </Stack>
            {score !== undefined && (
              <Typography
                variant="body2"
                sx={{
                  fontVariantNumeric: "tabular-nums",
                  color: "primary.main",
                  fontWeight: 700,
                }}
              >
                {score.toFixed(3)}
              </Typography>
            )}
            <IconButton
              size="small"
              disabled={busy}
              aria-label={`${candidate.label}を候補から削除`}
              onClick={() => onRemove(candidate.id)}
            >
              <DeleteOutlineOutlinedIcon fontSize="small" />
            </IconButton>
          </Stack>
          <Stack
            direction="row"
            useFlexGap
            sx={{ flexWrap: "wrap", gap: 0.75 }}
          >
            {mediaKinds.map((kind) => {
              const file = candidate.input[kind];
              return (
                file && <MediaPreview key={kind} kind={kind} file={file} />
              );
            })}
          </Stack>
        </Box>
      ))}
    </Stack>
  );
}
