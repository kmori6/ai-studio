import DownloadOutlinedIcon from "@mui/icons-material/DownloadOutlined";
import {
  Alert,
  Box,
  Button,
  FormControlLabel,
  Stack,
  Switch,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useCallback, useEffect, useRef, useState } from "react";
import { useObjectUrl } from "../../hooks/use-object-url";
import { decodeFile, encodeMonoWav } from "../../lib/audio-input";
import type { AudioPair } from "./api";

type Version = keyof AudioPair;

function rms(audio: AudioBuffer) {
  const samples = audio.getChannelData(0);
  let sum = 0;
  for (const value of samples) sum += value * value;
  return Math.sqrt(sum / samples.length);
}

async function matchVolume({
  original,
  enhanced,
}: AudioPair): Promise<AudioPair> {
  const [before, after] = await Promise.all([
    decodeFile(original, 48000),
    decodeFile(enhanced, 48000),
  ]);
  const beforeLevel = rms(before);
  const afterLevel = rms(after);
  if (Math.min(beforeLevel, afterLevel) < 0.00001)
    return { original, enhanced };
  if (beforeLevel > afterLevel) {
    return {
      original: encodeMonoWav(before, original.name, afterLevel / beforeLevel),
      enhanced,
    };
  }
  return {
    original,
    enhanced: encodeMonoWav(after, enhanced.name, beforeLevel / afterLevel),
  };
}

export function AudioComparison({ result }: { result: AudioPair }) {
  const [version, setVersion] = useState<Version>("enhanced");
  const [matched, setMatched] = useState<AudioPair>();
  const [matchEnabled, setMatchEnabled] = useState(true);
  const [matchError, setMatchError] = useState(false);
  const player = useRef<HTMLAudioElement>(null);
  const resume = useRef<{ time: number; playing: boolean } | null>(null);
  const heard = matchEnabled && matched ? matched : result;
  const audioUrl = useObjectUrl(heard[version]);
  const downloadUrl = useObjectUrl(result.enhanced);

  const rememberPlayback = useCallback(() => {
    const audio = player.current;
    if (audio?.readyState) {
      resume.current = { time: audio.currentTime, playing: !audio.paused };
    }
  }, []);

  useEffect(() => {
    let active = true;
    void matchVolume(result).then(
      (audio) => {
        if (!active) return;
        rememberPlayback();
        setMatched(audio);
      },
      () => {
        if (active) setMatchError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [result, rememberPlayback]);

  return (
    <Stack spacing={1.25}>
      <ToggleButtonGroup
        size="small"
        exclusive
        value={version}
        aria-label="再生する音声"
        onChange={(_, value: Version | null) => {
          if (!value) return;
          rememberPlayback();
          setVersion(value);
        }}
      >
        <ToggleButton value="original">処理前</ToggleButton>
        <ToggleButton value="enhanced">処理後</ToggleButton>
      </ToggleButtonGroup>
      <Box
        component="audio"
        ref={player}
        controls
        preload="metadata"
        src={audioUrl}
        aria-label={version === "original" ? "処理前の音声" : "処理後の音声"}
        onLoadedMetadata={(event) => {
          if (!resume.current) return;
          const audio = event.currentTarget;
          const { time, playing } = resume.current;
          resume.current = null;
          audio.currentTime = Math.min(time, audio.duration);
          if (playing && audio.currentTime < audio.duration)
            void audio.play().catch(() => {});
        }}
        sx={{ width: "100%" }}
      />
      <FormControlLabel
        control={
          <Switch
            size="small"
            checked={matchEnabled && !matchError}
            disabled={!matched}
            slotProps={{ input: { role: "switch" } }}
            onChange={(_, enabled) => {
              rememberPlayback();
              setMatchEnabled(enabled);
            }}
          />
        }
        label="再生音量をそろえる"
      />
      {matchError && <Alert severity="info">元の音量で再生しています。</Alert>}
      <Button
        component="a"
        variant="outlined"
        href={downloadUrl}
        download="音声強調.wav"
        disabled={!downloadUrl}
        startIcon={<DownloadOutlinedIcon />}
        sx={{ alignSelf: "flex-start" }}
      >
        WAV を保存
      </Button>
      <Typography variant="caption" color="text.secondary">
        音量調整は聴き比べにのみ適用されます。
      </Typography>
    </Stack>
  );
}
