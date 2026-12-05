import { Box, TextField } from "@mui/material";
import type { DecisionSettings, FormatId } from "./decision-formats";

export function DecisionOptions({
  format,
  settings,
  disabled,
  onChange,
}: {
  format: FormatId;
  settings: DecisionSettings;
  disabled: boolean;
  onChange: (settings: DecisionSettings) => void;
}) {
  function field(name: keyof DecisionSettings) {
    return {
      id: `decision-option-${name}`,
      value: settings[name],
      onChange: (
        event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
      ) => onChange({ ...settings, [name]: event.target.value }),
      disabled,
      size: "small" as const,
    };
  }

  if (format === "choice" || format === "multiple" || format === "score") {
    return (
      <TextField
        {...field("criteria")}
        label={
          format === "score" ? "評価段階（criteria）" : "選択肢（criteria）"
        }
        helperText={
          format === "score"
            ? "低い順に、1行に1段階ずつ入力します。"
            : "1行に1つ。「候補名: 説明」または候補名だけを入力できます。"
        }
        multiline
        minRows={3}
        maxRows={8}
        fullWidth
      />
    );
  }
  if (format === "estimate") {
    return (
      <Box
        sx={{
          display: "grid",
          gap: 1.5,
          gridTemplateColumns: {
            xs: "repeat(2, minmax(0, 1fr))",
            sm: "repeat(3, minmax(0, 1fr))",
          },
        }}
      >
        <TextField {...field("low")} type="number" label="最小値" fullWidth />
        <TextField {...field("high")} type="number" label="最大値" fullWidth />
        <TextField
          {...field("step")}
          type="number"
          label="刻み幅"
          helperText="任意"
          slotProps={{
            inputLabel: { shrink: true },
            htmlInput: { step: "any" },
          }}
          sx={{ gridColumn: { xs: "1 / -1", sm: "auto" } }}
          fullWidth
        />
      </Box>
    );
  }
  if (format === "boxes") {
    return (
      <TextField
        {...field("max")}
        type="number"
        label="最大件数（max）"
        helperText="1〜16。空欄ならモデルの上限を使います。"
        fullWidth
      />
    );
  }
  if (format === "noul") {
    return (
      <Box component="details">
        <Box
          component="summary"
          sx={{
            cursor: "pointer",
            color: "text.secondary",
            fontSize: "0.875rem",
          }}
        >
          Yes / No の条件（criteria・任意）
        </Box>
        <Box
          sx={{
            display: "grid",
            gap: 1.5,
            mt: 2,
            gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", md: "1fr" },
          }}
        >
          <TextField {...field("yes")} label="Yes の条件" fullWidth />
          <TextField {...field("no")} label="No の条件" fullWidth />
        </Box>
      </Box>
    );
  }
  return null;
}
