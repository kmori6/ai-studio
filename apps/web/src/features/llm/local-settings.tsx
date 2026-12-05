import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import { useState } from "react";
import {
  preset,
  type Reasoning,
  type SamplingDraft,
  samplingFields,
} from "./settings";

export function LocalSettings({
  value,
  onChange,
  disabled,
}: {
  value: SamplingDraft;
  onChange: (value: SamplingDraft) => void;
  disabled: boolean;
}) {
  const [samplingOpen, setSamplingOpen] = useState(false);
  return (
    <Stack spacing={1.25}>
      <TextField
        select
        label="推論の深さ"
        value={value.reasoning_effort}
        onChange={(event) => {
          const effort = event.target.value as Reasoning;
          onChange({ ...value, reasoning_effort: effort });
        }}
        helperText="モデルが回答前に使う推論の深さです。"
        disabled={disabled}
      >
        <MenuItem value="off">Off · 推論なし</MenuItem>
        <MenuItem value="low">Low</MenuItem>
        <MenuItem value="high">High（公式デフォルト）</MenuItem>
        <MenuItem value="xhigh">XHigh</MenuItem>
      </TextField>
      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
        <Button
          size="small"
          variant="outlined"
          disabled={disabled}
          onClick={() => onChange(preset("high", value.max_tokens))}
        >
          Thinking 推奨値
        </Button>
        <Button
          size="small"
          variant="outlined"
          disabled={disabled}
          onClick={() => onChange(preset("off", value.max_tokens))}
        >
          Non-thinking 推奨値
        </Button>
      </Stack>
      <FormControlLabel
        control={
          <Switch
            checked={value.preserve_thinking}
            onChange={(_, checked) =>
              onChange({ ...value, preserve_thinking: checked })
            }
          />
        }
        disabled={disabled}
        label="前のターンの推論を引き継ぐ"
      />
      <Typography variant="body2" color="text.secondary">
        前の回答の推論内容を、次のターンの入力にも含めます。
      </Typography>
      <TextField
        label="最大出力トークン"
        type="number"
        size="small"
        value={value.max_tokens}
        onChange={(event) =>
          onChange({ ...value, max_tokens: event.target.value })
        }
        helperText="空欄なら、ローカルのコンテキスト容量まで生成できます。"
        slotProps={{ htmlInput: { min: 1, max: 131072, step: 1 } }}
        disabled={disabled}
      />
      <Button
        variant="outlined"
        size="small"
        onClick={() => setSamplingOpen(true)}
        sx={{ alignSelf: "flex-start" }}
      >
        サンプリング設定
      </Button>
      <Dialog
        open={samplingOpen}
        onClose={() => setSamplingOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>サンプリング設定</DialogTitle>
        <DialogContent dividers>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
              gap: 1.5,
              pt: 0.5,
            }}
          >
            {samplingFields.map(({ key, label, help, min, max, step }) => (
              <TextField
                key={key}
                label={label}
                type="number"
                size="small"
                value={value[key]}
                onChange={(event) =>
                  onChange({ ...value, [key]: event.target.value })
                }
                helperText={help}
                slotProps={{ htmlInput: { min, max, step } }}
                disabled={disabled}
              />
            ))}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSamplingOpen(false)}>閉じる</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
