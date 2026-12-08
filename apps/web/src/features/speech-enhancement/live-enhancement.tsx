import AttachFileOutlinedIcon from "@mui/icons-material/AttachFileOutlined";
import MicOutlinedIcon from "@mui/icons-material/MicOutlined";
import StopRoundedIcon from "@mui/icons-material/StopRounded";
import {
  Alert,
  Box,
  Button,
  FormControlLabel,
  LinearProgress,
  Link,
  MenuItem,
  Paper,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import { useRef, useState } from "react";
import { AudioWaveform } from "../../components/audio-waveform";
import { AudioComparison } from "./audio-comparison";
import { type GigaEdgeModel, gigaEdgeModels } from "./gigaedge";
import { useLiveEnhancement, waveformBins } from "./use-live-enhancement";

export function LiveEnhancement() {
  const [model, setModel] = useState<GigaEdgeModel>("quality48");
  const [normalization, setNormalization] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const live = useLiveEnhancement();
  const idle = live.phase === "idle";
  const progress = live.phase === "starting" || live.phase === "finishing";

  return (
    <Stack spacing={1.5}>
      <Stack direction="row" spacing={1.5} sx={{ flexWrap: "wrap" }}>
        <Link
          variant="caption"
          href="https://github.com/salute-developers/giga-edge-enhance"
          target="_blank"
          rel="noreferrer"
        >
          GigaEdge Enhance
        </Link>
        <Typography variant="caption" color="text.secondary">
          ブラウザ上でリアルタイムに雑音を抑えます。
        </Typography>
      </Stack>
      <Box
        sx={{
          display: "grid",
          gap: 1.5,
          gridTemplateColumns: { md: "repeat(2, minmax(0, 1fr))" },
        }}
      >
        <Paper variant="outlined" sx={{ p: 2, minWidth: 0 }}>
          <Stack spacing={1.25}>
            <Typography variant="h2">入力音声</Typography>
            <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 1 }}>
              {idle ? (
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<MicOutlinedIcon />}
                  onClick={() => {
                    setFileError("");
                    void live.start(null, model, normalization);
                  }}
                >
                  マイクで開始
                </Button>
              ) : (
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<StopRoundedIcon />}
                  onClick={live.stop}
                  disabled={live.phase === "finishing"}
                >
                  停止
                </Button>
              )}
              <Button
                size="small"
                variant="outlined"
                startIcon={<AttachFileOutlinedIcon />}
                disabled={!idle}
                onClick={() => picker.current?.click()}
              >
                音声ファイルを選ぶ
              </Button>
              <input
                ref={picker}
                hidden
                type="file"
                accept="audio/*,.wav,.mp3,.m4a,.ogg,.flac,.webm"
                aria-label="ストリーミング用音声ファイル"
                disabled={!idle}
                onChange={(event) => {
                  const selected = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (!selected) return;
                  if (!selected.size || selected.size > 32 * 1024 * 1024) {
                    setFileError("32 MB 以下の音声ファイルを選んでください。");
                    return;
                  }
                  setFile(selected);
                  setFileError("");
                }}
              />
              {file && (
                <Button
                  size="small"
                  variant="outlined"
                  disabled={!idle}
                  onClick={() => {
                    setFileError("");
                    void live.start(file, model, normalization);
                  }}
                >
                  ファイルを再生して処理
                </Button>
              )}
            </Stack>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ overflowWrap: "anywhere" }}
            >
              {file?.name ?? "最大60秒 · ファイルは32 MBまで"}
            </Typography>
            <TextField
              select
              size="small"
              label="モデル"
              value={model}
              onChange={(event) =>
                setModel(event.target.value as GigaEdgeModel)
              }
              disabled={!idle}
              helperText="標準は処理速度と音質のバランス向け。ハイブリッドは音の細部を補い、8 kHz は通話帯域向けです。"
            >
              {gigaEdgeModels.map(({ value, label }) => (
                <MenuItem key={value} value={value}>
                  {label}
                </MenuItem>
              ))}
            </TextField>
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  checked={normalization}
                  onChange={(_, value) => setNormalization(value)}
                  disabled={!idle}
                />
              }
              label="音量を整える"
            />
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  checked={live.monitorEnabled}
                  onChange={(_, value) => live.monitor(value)}
                />
              }
              label="処理音をリアルタイムで聴く"
            />
            <Typography variant="caption" color="text.secondary">
              マイクの音を聴くときは、ハウリングを避けるためヘッドホンを使ってください。
            </Typography>
            {(fileError || live.error) && (
              <Alert severity="error">{fileError || live.error}</Alert>
            )}
          </Stack>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2, minWidth: 0 }}>
          <Stack spacing={1.25}>
            <Typography variant="h2">聴き比べ</Typography>
            {progress && (
              <Stack spacing={0.75}>
                <Typography variant="body2" role="status">
                  {live.phase === "starting"
                    ? "音声処理を準備中です。"
                    : "残りの音声を処理中です。"}
                </Typography>
                <LinearProgress aria-label="ストリーミングの進行状況" />
              </Stack>
            )}
            {live.phase === "running" && (
              <>
                <Typography variant="body2" role="status">
                  処理中 · {Math.floor(live.elapsed)} 秒
                </Typography>
                <Typography variant="caption">処理前</Typography>
                <AudioWaveform
                  peaks={live.waveforms[0]}
                  capacity={waveformBins}
                  label="処理前の波形"
                />
                <Typography variant="caption">処理後</Typography>
                <AudioWaveform
                  peaks={live.waveforms[1]}
                  capacity={waveformBins}
                  label="処理後の波形"
                  secondary
                />
              </>
            )}
            {live.warning && (
              <Alert severity="warning">
                処理が追いつかない場合は、標準または軽量モデルをお試しください。
              </Alert>
            )}
            {live.result && <AudioComparison result={live.result} />}
            {idle && !live.result && (
              <Typography variant="body2" color="text.secondary">
                停止後に元の音声と処理音を聴き比べ、処理音を WAV
                で保存できます。
              </Typography>
            )}
          </Stack>
        </Paper>
      </Box>
    </Stack>
  );
}
