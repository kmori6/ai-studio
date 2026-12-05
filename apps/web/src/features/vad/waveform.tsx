import { Box, Stack, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { useEffect, useRef } from "react";
import type { Analysis } from "./api";

export function timeLabel(seconds: number) {
  const tenths = Math.floor(seconds * 10);
  const minutes = Math.floor(tenths / 600);
  return `${minutes}:${String(Math.floor(tenths / 10) % 60).padStart(2, "0")}.${tenths % 10}`;
}

export function Waveform({
  analysis,
  position,
}: {
  analysis: Analysis;
  position: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const theme = useTheme();

  useEffect(() => {
    const element = canvas.current;
    const ctx = element?.getContext("2d");
    if (!element || !ctx) return;
    const { width, height } = element;
    ctx.fillStyle = theme.palette.background.default;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = theme.palette.primary.light;
    for (const segment of analysis.segments) {
      const start = (segment.start / analysis.duration) * width;
      const end = (segment.end / analysis.duration) * width;
      ctx.fillRect(start, 0, end - start, height);
    }
    ctx.fillStyle = theme.palette.divider;
    ctx.fillRect(0, height / 2, width, 1);
    const bin = width / analysis.waveform.length;
    let segment = 0;
    analysis.waveform.forEach(([min, max], i) => {
      const time = ((i + 0.5) / analysis.waveform.length) * analysis.duration;
      while (
        segment < analysis.segments.length &&
        analysis.segments[segment].end <= time
      )
        segment++;
      ctx.fillStyle =
        analysis.segments[segment]?.start <= time
          ? theme.palette.primary.main
          : theme.palette.text.secondary;
      const top = height / 2 - Math.min(1, max) * height * 0.46;
      const bottom = height / 2 - Math.max(-1, min) * height * 0.46;
      ctx.fillRect(
        i * bin,
        top,
        Math.max(1, bin * 0.82),
        Math.max(1, bottom - top),
      );
    });
  }, [analysis, theme]);

  return (
    <Stack spacing={0.75}>
      <Box sx={{ position: "relative", overflow: "hidden", borderRadius: 1.5 }}>
        <Box
          component="canvas"
          ref={canvas}
          width={1536}
          height={256}
          role="img"
          aria-label="音声波形。青い背景は検出された発話区間です。"
          sx={{ width: "100%", height: { xs: 96, sm: 112 }, display: "block" }}
        />
        {position > 0 && (
          <Box
            aria-hidden="true"
            sx={{
              position: "absolute",
              insetBlock: 0,
              left: `${Math.min(100, (100 * position) / analysis.duration)}%`,
              width: 2,
              bgcolor: "text.primary",
              pointerEvents: "none",
            }}
          />
        )}
      </Box>
      <Stack direction="row" sx={{ justifyContent: "space-between" }}>
        <Typography variant="caption" color="text.secondary">
          0:00.0
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {timeLabel(analysis.duration)}
        </Typography>
      </Stack>
    </Stack>
  );
}
