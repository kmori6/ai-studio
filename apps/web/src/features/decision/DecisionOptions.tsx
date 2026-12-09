import { Box, Stack, TextField } from "@mui/material";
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

  return (
    <>
      {format !== "predicate" && (
        <TextField
          {...field("criteria")}
          label="選択肢"
          helperText="2〜20件。1行に1つ、「候補名: 説明」または候補名だけを入力します。"
          multiline
          minRows={3}
          maxRows={8}
          fullWidth
        />
      )}
      <Box component="details">
        <Box
          component="summary"
          sx={{
            cursor: "pointer",
            color: "text.secondary",
            fontSize: "0.875rem",
          }}
        >
          判定ルールと背景情報（任意）
        </Box>
        <Stack spacing={1.25} sx={{ mt: 1.25 }}>
          <TextField
            {...field("rules")}
            label="判定ルール"
            multiline
            maxRows={5}
            slotProps={{ htmlInput: { maxLength: 4000 } }}
          />
          <TextField
            {...field("context")}
            label="背景情報"
            multiline
            maxRows={5}
            slotProps={{ htmlInput: { maxLength: 4000 } }}
          />
          {format === "predicate" && (
            <>
              <TextField
                {...field("yes")}
                label="Yes の条件"
                slotProps={{ htmlInput: { maxLength: 300 } }}
              />
              <TextField
                {...field("no")}
                label="No の条件"
                slotProps={{ htmlInput: { maxLength: 300 } }}
              />
            </>
          )}
        </Stack>
      </Box>
    </>
  );
}
