import { Box, ButtonBase, Typography } from "@mui/material";
import { blockLabel, type OcrResult } from "./api";

export function DocumentPreview({
  result,
  inputImage,
  selected,
  onSelect,
}: {
  result: OcrResult | null;
  inputImage?: string;
  selected: number | null;
  onSelect: (index: number) => void;
}) {
  const src = result?.preview ?? inputImage;
  if (!src) return null;

  return (
    <Box
      sx={{
        bgcolor: "background.default",
        borderRadius: 1,
        overflow: "auto",
        maxHeight: { md: "calc(100dvh - 250px)" },
      }}
    >
      <Box
        sx={{
          position: "relative",
          width: "100%",
          mx: "auto",
          maxWidth: result
            ? {
                md: `max(160px, calc((100dvh - 255px) * ${result.width / result.height}))`,
              }
            : undefined,
        }}
      >
        <Box
          component="img"
          src={src}
          alt={result ? `原本の ${result.page} ページ目` : "選択した画像"}
          sx={{ width: "100%", display: "block" }}
        />
        {result?.blocks.map(({ id, bounds, label }, index) => {
          const [left, top, right, bottom] = bounds;
          return (
            <ButtonBase
              key={id}
              type="button"
              aria-label={`原本の領域 ${index + 1} ${blockLabel(label)}`}
              aria-pressed={index === selected}
              onClick={() => onSelect(index)}
              sx={{
                position: "absolute",
                left: `${left * 100}%`,
                top: `${top * 100}%`,
                width: `${(right - left) * 100}%`,
                height: `${(bottom - top) * 100}%`,
                minWidth: 0,
                border: index === selected ? 2 : 1,
                borderColor: "primary.main",
                bgcolor:
                  index === selected
                    ? "rgba(35, 73, 197, 0.16)"
                    : "transparent",
                "&:hover, &:focus-visible": {
                  bgcolor: "rgba(35, 73, 197, 0.2)",
                },
              }}
            />
          );
        })}
      </Box>
      {result && result.pages > 1 && (
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: "block", textAlign: "center", py: 0.5 }}
        >
          {result.page} / {result.pages} ページ
        </Typography>
      )}
    </Box>
  );
}
