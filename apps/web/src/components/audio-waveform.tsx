import { Box } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { useEffect, useRef } from "react";
import type { WaveformPeaks } from "../hooks/use-live-audio";

export function AudioWaveform({
  peaks,
  label,
  secondary = false,
  capacity,
  position,
}: {
  peaks: WaveformPeaks;
  label: string;
  secondary?: boolean;
  capacity?: number;
  position?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const theme = useTheme();

  useEffect(() => {
    const element = canvas.current;
    const ctx = element?.getContext("2d");
    if (!element || !ctx) return;
    const { width, height } = element;
    const center = height / 2;
    const scale = (height - 4) / 2;
    ctx.fillStyle = theme.palette.background.default;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = theme.palette.divider;
    ctx.fillRect(0, center, width, 1);
    const step = width / (capacity ?? Math.max(1, peaks.length));
    const start = capacity ? width - peaks.length * step : 0;
    ctx.fillStyle = secondary
      ? theme.palette.secondary.main
      : theme.palette.primary.main;
    peaks.forEach(([min, max], index) => {
      const top = center - Math.min(1, max) * scale;
      const bottom = center - Math.max(-1, min) * scale;
      ctx.fillRect(
        start + index * step,
        top,
        Math.max(1, step * 0.85),
        Math.max(1, bottom - top),
      );
    });
  }, [theme, peaks, secondary, capacity]);

  return (
    <Box sx={{ position: "relative", borderRadius: 1.5, overflow: "hidden" }}>
      <Box
        component="canvas"
        ref={canvas}
        width={1536}
        height={144}
        role="img"
        aria-label={label}
        sx={{ width: "100%", height: { xs: 64, sm: 80 }, display: "block" }}
      />
      {position !== undefined && (
        <Box
          aria-hidden="true"
          sx={{
            position: "absolute",
            insetBlock: 0,
            left: `min(calc(100% - 2px), ${position * 100}%)`,
            width: 2,
            bgcolor: "text.primary",
            pointerEvents: "none",
          }}
        />
      )}
    </Box>
  );
}
