import { MenuItem, Stack, TextField } from "@mui/material";
import type { CloudSettings } from "./cloud";

export function CloudSettingsPanel({
  settings,
  onChange,
  streaming,
}: {
  settings: CloudSettings;
  onChange: (value: CloudSettings) => void;
  streaming: boolean;
}) {
  return (
    <Stack spacing={2} sx={{ pt: 0.5 }}>
      <TextField
        label="背景・文脈"
        value={settings.prompt}
        onChange={(event) =>
          onChange({ ...settings, prompt: event.target.value })
        }
        multiline
        minRows={2}
        slotProps={{ htmlInput: { maxLength: 500 } }}
        helperText="会話の場面や話題を伝えます。500文字まで。"
      />
      <TextField
        label="キーワード"
        value={settings.keywords}
        onChange={(event) =>
          onChange({ ...settings, keywords: event.target.value })
        }
        multiline
        minRows={2}
        helperText="人名・製品名・略語などを1行に1つ入力します。"
      />
      <TextField
        label="言語のヒント"
        value={settings.languages}
        onChange={(event) =>
          onChange({ ...settings, languages: event.target.value })
        }
        placeholder="ja, en"
        helperText="複数可。空欄の場合は言語を指定しません。"
      />
      {streaming && (
        <TextField
          select
          label="認識の遅延"
          value={settings.delay}
          onChange={(event) =>
            onChange({
              ...settings,
              delay: event.target.value as CloudSettings["delay"],
            })
          }
          helperText="遅延を長くすると、より多くの音声を聞いてから文字を返します。"
        >
          <MenuItem value="minimal">最小</MenuItem>
          <MenuItem value="low">低</MenuItem>
          <MenuItem value="medium">中</MenuItem>
          <MenuItem value="high">高</MenuItem>
          <MenuItem value="xhigh">最大</MenuItem>
        </TextField>
      )}
    </Stack>
  );
}
