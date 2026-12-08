import { Box } from "@mui/material";
import { useObjectUrl } from "../../hooks/use-object-url";
import { isRecord } from "./decision-api";

function readBox(value: unknown) {
  if (!isRecord(value)) return [];
  const { top, bottom, left, right } = value;
  if (
    typeof top !== "number" ||
    typeof bottom !== "number" ||
    typeof left !== "number" ||
    typeof right !== "number" ||
    !(
      0 <= top &&
      top <= bottom &&
      bottom <= 1 &&
      0 <= left &&
      left <= right &&
      right <= 1
    )
  ) {
    return [];
  }
  return [{ top, bottom, left, right }];
}

export function DetectionPreview({
  file,
  answer,
}: {
  file: File;
  answer: Record<string, unknown>;
}) {
  const url = useObjectUrl(file);
  const boxes = Array.isArray(answer.boxes)
    ? answer.boxes.flatMap((entry: unknown) =>
        isRecord(entry) ? readBox(entry.box) : [],
      )
    : readBox(answer.box);
  if (!url || !boxes.length) return null;

  return (
    <Box sx={{ position: "relative", borderRadius: 1, overflow: "hidden" }}>
      <Box
        component="img"
        src={url}
        alt={`検出した範囲を表示した画像（${boxes.length}件）`}
        sx={{ display: "block", width: "100%", height: "auto" }}
      />
      {boxes.map(({ top, bottom, left, right }) => (
        <Box
          key={`${top}:${bottom}:${left}:${right}`}
          aria-hidden="true"
          sx={{
            position: "absolute",
            pointerEvents: "none",
            top: `${top * 100}%`,
            left: `${left * 100}%`,
            width: `${(right - left) * 100}%`,
            height: `${(bottom - top) * 100}%`,
            border: "2px solid #1664db",
            boxShadow: "0 0 0 1px white inset",
          }}
        />
      ))}
    </Box>
  );
}
