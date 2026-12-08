import { Box, ButtonBase, Stack, Typography } from "@mui/material";
import { AudioWaveform } from "../../components/audio-waveform";
import type { WaveformPeaks } from "../../hooks/use-live-audio";
import type { Segment } from "./api";

const speakerColors = [
  "#2349c5",
  "#07806b",
  "#9354ad",
  "#b95118",
  "#126e90",
  "#b23571",
  "#66661d",
  "#a23843",
];

export function timeLabel(time: number) {
  const centiseconds = Math.round(time * 100);
  const minutes = Math.floor(centiseconds / 6000);
  const seconds = Math.floor(centiseconds / 100) % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}.${String(centiseconds % 100).padStart(2, "0")}`;
}

export function speakerLabel(speaker: number) {
  return `話者 ${speaker + 1}`;
}

export function SpeakerTimeline({
  peaks,
  segments,
  start,
  end,
  capacity,
  position,
  onSeek,
}: {
  peaks: WaveformPeaks;
  segments: Segment[];
  start: number;
  end: number;
  capacity?: number;
  position?: number;
  onSeek?: (seconds: number) => void;
}) {
  const lanes = new Map<number, Segment[]>();
  for (const segment of segments) {
    if (segment.end <= start || segment.start >= end) continue;
    const lane = lanes.get(segment.speaker) ?? [];
    lane.push(segment);
    lanes.set(segment.speaker, lane);
  }
  const duration = end - start;

  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: "4.5rem minmax(0, 1fr)",
        alignItems: "center",
        gap: 0.5,
      }}
    >
      <Typography variant="caption" color="text.secondary">
        波形
      </Typography>
      <AudioWaveform
        peaks={peaks}
        label="音声波形"
        capacity={capacity}
        position={
          position === undefined ? undefined : (position - start) / duration
        }
      />
      {[...lanes]
        .sort(([a], [b]) => a - b)
        .map(([speaker, entries]) => {
          const color = speakerColors[speaker % speakerColors.length];
          return (
            <Box key={speaker} sx={{ display: "contents" }}>
              <Stack
                direction="row"
                spacing={0.5}
                sx={{ alignItems: "center" }}
              >
                <Box
                  sx={{ bgcolor: color, width: 8, height: 8, borderRadius: 1 }}
                />
                <Typography variant="caption">
                  {speakerLabel(speaker)}
                </Typography>
              </Stack>
              <Box
                role="group"
                aria-label={speakerLabel(speaker)}
                sx={{
                  bgcolor: "background.default",
                  borderRadius: 1,
                  height: 22,
                  position: "relative",
                }}
              >
                {entries.map((segment) => {
                  const left =
                    (Math.max(start, segment.start) - start) / duration;
                  const right = (Math.min(end, segment.end) - start) / duration;
                  const style = {
                    position: "absolute",
                    insetBlock: 2,
                    left: `${100 * left}%`,
                    width: `${100 * (right - left)}%`,
                    bgcolor: color,
                    borderRadius: 0.5,
                  } as const;
                  const key = `${segment.start}-${segment.end}`;
                  return onSeek ? (
                    <ButtonBase
                      key={key}
                      aria-label={`${speakerLabel(speaker)} ${timeLabel(segment.start)}から再生`}
                      onClick={() => onSeek(segment.start)}
                      sx={{
                        ...style,
                        "&:focus-visible": {
                          outline: "2px solid",
                          outlineOffset: 1,
                          zIndex: 1,
                        },
                      }}
                    />
                  ) : (
                    <Box key={key} aria-hidden="true" sx={style} />
                  );
                })}
              </Box>
            </Box>
          );
        })}
      <Stack
        direction="row"
        sx={{ gridColumn: 2, justifyContent: "space-between" }}
      >
        <Typography variant="caption" color="text.secondary">
          {timeLabel(Math.max(0, start))}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {timeLabel(end)}
        </Typography>
      </Stack>
    </Box>
  );
}
