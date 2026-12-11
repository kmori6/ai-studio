import {
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  Link,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import type { ReactNode } from "react";
import type {
  JsonObject,
  CloudSettings as Settings,
} from "./responses-settings";

const toolExamples: Record<string, JsonObject> = {
  "Function calling": {
    type: "function",
    name: "lookup_book",
    description: "指定されたタイトルの本を検索する。",
    strict: true,
    parameters: {
      type: "object",
      properties: { title: { type: "string" } },
      required: ["title"],
      additionalProperties: false,
    },
  },
  "Code Interpreter": { type: "code_interpreter", container: { type: "auto" } },
  画像生成: { type: "image_generation" },
  ファイル検索: { type: "file_search", vector_store_ids: ["vs_..."] },
};

export function JsonEditor({
  label,
  value,
  onChange,
  disabled,
  helperText,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  helperText?: string;
}) {
  return (
    <TextField
      fullWidth
      size="small"
      multiline
      minRows={3}
      maxRows={12}
      label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
      helperText={helperText}
      slotProps={{
        input: { sx: { fontFamily: "monospace", fontSize: "0.8rem" } },
      }}
    />
  );
}

export function SettingsGroup({
  title,
  children,
  open,
}: {
  title: string;
  children: ReactNode;
  open?: boolean;
}) {
  return (
    <Box
      component="details"
      open={open}
      sx={{ borderTop: 1, borderColor: "divider", pt: 1 }}
    >
      <Typography
        component="summary"
        variant="subtitle2"
        sx={{ cursor: "pointer", py: 0.5 }}
      >
        {title}
      </Typography>
      <Stack spacing={1.25} sx={{ pt: 1 }}>
        {children}
      </Stack>
    </Box>
  );
}

export function CloudSettings({
  value,
  onChange,
  disabled,
}: {
  value: Settings;
  onChange: (value: Settings) => void;
  disabled: boolean;
}) {
  function change<K extends keyof Settings>(key: K, next: Settings[K]) {
    onChange({ ...value, [key]: next });
  }

  function select(
    key: keyof Settings,
    label: string,
    options: (string | [string, string])[],
  ) {
    return (
      <TextField
        select
        size="small"
        label={label}
        value={value[key]}
        onChange={(event) => change(key, event.target.value)}
        disabled={disabled}
        slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
      >
        {options.map((option) => {
          const [id, name] =
            typeof option === "string"
              ? [option, option || "API の既定値"]
              : option;
          return (
            <option key={id} value={id}>
              {name}
            </option>
          );
        })}
      </TextField>
    );
  }

  function field(key: keyof Settings, label: string, numeric = false) {
    return (
      <TextField
        size="small"
        label={label}
        value={value[key]}
        onChange={(event) => change(key, event.target.value)}
        disabled={disabled}
        slotProps={
          numeric ? { htmlInput: { inputMode: "decimal" } } : undefined
        }
      />
    );
  }

  const addTool = (
    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const tool = toolExamples[event.target.value];
    if (!tool) return;
    try {
      const current: unknown = JSON.parse(value.tools || "[]");
      if (!Array.isArray(current)) throw new Error();
      if (
        !current.some((entry) => JSON.stringify(entry) === JSON.stringify(tool))
      ) {
        change("tools", JSON.stringify([...current, tool], null, 2));
      }
    } catch {
      event.target.setCustomValidity("ツール定義の JSON を修正してください。");
      event.target.reportValidity();
      event.target.setCustomValidity("");
    }
  };

  return (
    <>
      <SettingsGroup title="推論" open>
        {select("effort", "推論の深さ", [
          "",
          "low",
          "medium",
          "high",
          "xhigh",
          "max",
        ])}
        {select("summary", "推論の要約", ["", "auto", "concise", "detailed"])}
        {select("context", "推論の引き継ぎ", [
          "",
          "auto",
          "current_turn",
          "all_turns",
        ])}
      </SettingsGroup>
      <SettingsGroup title="Web 検索とツール" open>
        {select("web", "Web 検索", [
          ["off", "オフ"],
          ["live", "自動 · ライブ検索"],
          ["cache", "自動 · キャッシュのみ"],
          ["required", "必ず検索 · ライブ"],
          ["required-cache", "必ず検索 · キャッシュのみ"],
        ])}
        {value.web !== "off" && (
          <>
            {select("webContext", "検索コンテキスト", [
              "",
              "low",
              "medium",
              "high",
            ])}
            {field("domains", "検索を許可するドメイン")}
          </>
        )}
        <TextField
          select
          size="small"
          label="ツールの例を追加"
          value=""
          onChange={addTool}
          disabled={disabled}
          slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
        >
          <option value="">選択してください</option>
          {Object.keys(toolExamples).map((example) => (
            <option key={example}>{example}</option>
          ))}
        </TextField>
        <JsonEditor
          label="ツール定義"
          value={value.tools}
          onChange={(next) => change("tools", next)}
          disabled={disabled}
          helperText="tools の配列。Function calling の引数と戻り値は応答欄で確認・入力できます。"
        />
        {field("toolChoice", "ツール選択")}
        <Typography variant="caption" color="text.secondary">
          auto・none・required、または呼び出すツールを指定する JSON
        </Typography>
        {select("parallel", "並列ツール呼び出し", [
          "",
          ["true", "許可"],
          ["false", "無効"],
        ])}
        {field("maxTools", "組み込みツール呼び出し上限", true)}
      </SettingsGroup>
      <SettingsGroup title="出力と実行方法">
        {select("verbosity", "回答の詳しさ", ["", "low", "medium", "high"])}
        {select("format", "出力形式", [
          ["text", "テキスト"],
          ["json_object", "JSON"],
          ["json_schema", "JSON Schema"],
        ])}
        {value.format === "json_schema" && (
          <>
            <JsonEditor
              label="JSON Schema の設定"
              value={value.schema}
              onChange={(next) => change("schema", next)}
              disabled={disabled}
              helperText="name、schema、strict を指定します。"
            />
            <Button
              size="small"
              disabled={disabled || Boolean(value.schema.trim())}
              onClick={() =>
                change(
                  "schema",
                  JSON.stringify(
                    {
                      name: "answer",
                      strict: true,
                      schema: {
                        type: "object",
                        properties: { answer: { type: "string" } },
                        required: ["answer"],
                        additionalProperties: false,
                      },
                    },
                    null,
                    2,
                  ),
                )
              }
            >
              JSON Schema の例を読み込む
            </Button>
          </>
        )}
        {field("maxOutput", "最大出力トークン", true)}
        {field("temperature", "Temperature", true)}
        {field("topP", "Top P", true)}
        {select("truncation", "コンテキストの切り詰め", [
          "",
          "auto",
          "disabled",
        ])}
        {select("tier", "サービスティア", [
          "",
          "auto",
          "default",
          "flex",
          "priority",
        ])}
        {select("imageDetail", "入力画像の精度", [
          "",
          "auto",
          "low",
          "high",
          "original",
        ])}
        {select("delivery", "実行方法", [
          ["stream", "ストリーミング"],
          ["json", "一括受信"],
          ["background", "バックグラウンド"],
        ])}
        <FormControlLabel
          control={
            <Checkbox
              checked={value.store || value.delivery === "background"}
              onChange={(event) => change("store", event.target.checked)}
              disabled={disabled || value.delivery === "background"}
            />
          }
          label="レスポンスを API に保存"
        />
      </SettingsGroup>
      <SettingsGroup title="詳細リクエスト">
        <JsonEditor
          label="詳細リクエスト JSON"
          value={value.advanced}
          onChange={(next) => change("advanced", next)}
          disabled={disabled}
          helperText="同名のフォーム設定を上書きします。include、metadata、stream_options、previous_response_id、conversation、input などを指定できます。"
        />
        <FormControlLabel
          control={
            <Checkbox
              checked={value.multiAgent}
              onChange={(event) => change("multiAgent", event.target.checked)}
              disabled={disabled}
            />
          }
          label="Multi-agent ベータ"
        />
        <Link
          href="https://developers.openai.com/api/reference/resources/responses/methods/create"
          target="_blank"
          rel="noreferrer"
        >
          Responses API リファレンス
        </Link>
      </SettingsGroup>
    </>
  );
}
