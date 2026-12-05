import {
  Button,
  FormControl,
  FormControlLabel,
  FormHelperText,
  InputLabel,
  Select,
  Slider,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import {
  contextOptions,
  defaultSettings,
  languageOptions,
  type Mode,
  type Settings,
} from "./settings";

type Props = {
  mode: Mode;
  settings: Settings;
  disabled: boolean;
  onChange: (settings: Settings) => void;
};

export function SettingsPanel({ mode, settings, disabled, onChange }: Props) {
  function update<Key extends keyof Settings>(key: Key, value: Settings[Key]) {
    onChange({ ...settings, [key]: value });
  }
  return (
    <Stack spacing={1.75} sx={{ pt: 0.5 }}>
      <FormControl fullWidth size="small" disabled={disabled}>
        <InputLabel htmlFor="language">認識言語</InputLabel>
        <Select
          native
          value={settings.language}
          label="認識言語"
          inputProps={{
            id: "language",
            "aria-describedby": "language-help",
          }}
          onChange={(event) => update("language", event.target.value)}
        >
          <option value="auto">自動検出</option>
          {languageOptions.map(({ name, choices }) => (
            <optgroup key={name} label={name}>
              {choices.map(({ code, name: displayName }) => (
                <option key={code} value={code}>
                  {displayName}（{code}）
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
        <FormHelperText id="language-help">
          分かっている言語を指定すると、モデルがその言語を手がかりに認識します。
        </FormHelperText>
      </FormControl>
      {mode === "streaming" && (
        <>
          <FormControl fullWidth size="small" disabled={disabled}>
            <InputLabel htmlFor="lookahead">チャンク長</InputLabel>
            <Select
              native
              value={settings.right_context}
              label="チャンク長"
              inputProps={{
                id: "lookahead",
                "aria-describedby": "lookahead-help",
              }}
              onChange={(event) =>
                update("right_context", Number(event.target.value))
              }
            >
              {contextOptions.map(({ frames, milliseconds }) => (
                <option key={frames} value={frames}>
                  {milliseconds} ms{frames === 3 ? "（標準）" : ""}
                </option>
              ))}
            </Select>
            <FormHelperText id="lookahead-help">
              短いほど素早く反応します。長いほど後続の音声を参照でき、精度向上が期待できます。変更後の初回はモデルを再読み込みします。
            </FormHelperText>
          </FormControl>
          <BoxedOption
            label="無音で発話を区切る"
            checked={settings.endpointing}
            disabled={disabled}
            description="一定時間の無音を検出すると、その発話だけを確定してマイクの認識を続けます。"
            onChange={(value) => update("endpointing", value)}
          />
          {settings.endpointing && (
            <TextField
              type="number"
              label="無音の長さ（ms）"
              size="small"
              disabled={disabled}
              value={settings.silence_ms}
              onChange={(event) =>
                update("silence_ms", Number(event.target.value))
              }
              slotProps={{ htmlInput: { min: 200, max: 3000, step: 100 } }}
              helperText="200〜3,000 ms。短くすると細かく区切られます。"
            />
          )}
        </>
      )}
      <BoxedOption
        label="句読点・大文字化"
        checked={settings.punctuation}
        disabled={disabled}
        description="自動句読点・大文字化を要求します。モデルが元から出した句読点は、オフでも残ることがあります。"
        onChange={(value) => update("punctuation", value)}
      />
      <BoxedOption
        label="タイムスタンプ"
        checked={settings.timestamps}
        disabled={disabled}
        description="確定結果に、ランタイムが返した文字や語句の開始・終了時刻を表示します。"
        onChange={(value) => update("timestamps", value)}
      />
      <TextField
        label="単語ブースト"
        placeholder="例　固有名詞や専門用語"
        multiline
        minRows={2}
        size="small"
        disabled={disabled}
        value={settings.phrases}
        onChange={(event) => update("phrases", event.target.value)}
        helperText="認識候補として優先したい語句を1行に1つ入力します。30行まで。"
      />
      {settings.phrases.trim() && (
        <Stack sx={{ px: 0.5 }}>
          <Typography variant="body2" id="boost-label">
            ブーストの強さ　{settings.boost}
          </Typography>
          <Slider
            aria-labelledby="boost-label"
            disabled={disabled}
            min={0}
            max={5}
            step={0.5}
            value={settings.boost}
            onChange={(_event, value) => update("boost", Number(value))}
          />
          <FormHelperText>
            2〜3が目安です。強すぎると別の発話も入力した単語として認識されることがあります。
          </FormHelperText>
        </Stack>
      )}
      <Button
        size="small"
        disabled={disabled}
        onClick={() => onChange(defaultSettings)}
        sx={{ alignSelf: "flex-start" }}
      >
        既定値に戻す
      </Button>
    </Stack>
  );
}

function BoxedOption({
  label,
  checked,
  disabled,
  description,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  description: string;
  onChange: (value: boolean) => void;
}) {
  return (
    <Stack>
      <FormControlLabel
        label={label}
        disabled={disabled}
        control={
          <Switch
            checked={checked}
            onChange={(_event, value) => onChange(value)}
          />
        }
      />
      <FormHelperText sx={{ mt: 0 }}>{description}</FormHelperText>
    </Stack>
  );
}
