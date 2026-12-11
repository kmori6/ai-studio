import { Alert, Button, TextField } from "@mui/material";
import { JsonEditor, SettingsGroup } from "./cloud-settings";
import {
  type JsonObject,
  jsonObject,
  outputFormat,
  parseObject,
  parseToolChoice,
  parseTools,
} from "./responses-settings";
import { parseSettings, type SamplingDraft } from "./settings";

const localModelId = "qwen4-35b-a3b";
export const initialLocalResponsesSettings = {
  format: "text",
  schema: "",
  tools: "",
  toolChoice: "",
  parallel: "",
  delivery: "stream",
  advanced: "",
};

type Settings = typeof initialLocalResponsesSettings;

const functionExample = [
  {
    type: "function",
    name: "lookup_book",
    description: "指定されたタイトルの本の情報を取得する。",
    parameters: {
      type: "object",
      properties: { title: { type: "string" } },
      required: ["title"],
      additionalProperties: false,
    },
  },
];

const schemaExample = {
  name: "answer",
  schema: {
    type: "object",
    properties: { answer: { type: "string" } },
    required: ["answer"],
    additionalProperties: false,
  },
};

export function localResponsesOptions(
  value: Settings,
  draft: SamplingDraft,
  instructions: string,
): JsonObject {
  const {
    temperature,
    top_p,
    max_tokens,
    reasoning_effort,
    preserve_thinking,
    ...sampling
  } = parseSettings(draft);
  const advanced = parseObject(value.advanced.trim(), "詳細リクエスト");
  const extra =
    advanced.extra_params === undefined
      ? {}
      : jsonObject(advanced.extra_params);
  if (!extra)
    throw new Error("extra_params には JSON オブジェクトを指定してください。");
  const template = jsonObject(extra.chat_template_kwargs);
  if (extra.chat_template_kwargs !== undefined && !template) {
    throw new Error(
      "chat_template_kwargs には JSON オブジェクトを指定してください。",
    );
  }
  const tools = parseTools(value.tools);
  return {
    stream: value.delivery === "stream",
    temperature,
    top_p,
    ...(instructions && { instructions }),
    ...(max_tokens !== null && { max_output_tokens: max_tokens }),
    reasoning: { effort: reasoning_effort },
    ...(value.format !== "text" && {
      text: { format: outputFormat(value.format, value.schema) },
    }),
    ...(tools.length > 0 && { tools }),
    ...(value.toolChoice.trim() && {
      tool_choice: parseToolChoice(value.toolChoice),
    }),
    ...(value.parallel && { parallel_tool_calls: value.parallel === "true" }),
    ...advanced,
    model: localModelId,
    extra_params: {
      ...sampling,
      ...extra,
      chat_template_kwargs: { preserve_thinking, ...template },
    },
  };
}

export function LocalResponsesSettings({
  value,
  onChange,
  disabled,
  canCount,
  inputTokens,
  onCount,
}: {
  value: Settings;
  onChange: (next: Settings) => void;
  disabled: boolean;
  canCount: boolean;
  inputTokens?: number;
  onCount: () => void;
}) {
  function change(key: keyof Settings, next: string) {
    onChange({ ...value, [key]: next });
  }

  function select(
    key: keyof Settings,
    label: string,
    options: [string, string][],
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
        {options.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </TextField>
    );
  }

  return (
    <>
      <SettingsGroup title="Function Calling" open>
        <JsonEditor
          label="ツール定義"
          value={value.tools}
          onChange={(next) => change("tools", next)}
          disabled={disabled}
          helperText="function 型のツールを JSON 配列で指定します。応答欄で引数を確認し、戻り値を入力できます。"
        />
        <Button
          size="small"
          disabled={disabled || Boolean(value.tools.trim())}
          onClick={() =>
            change("tools", JSON.stringify(functionExample, null, 2))
          }
        >
          ツール定義の例を読み込む
        </Button>
        <TextField
          size="small"
          label="ツール選択"
          value={value.toolChoice}
          onChange={(event) => change("toolChoice", event.target.value)}
          disabled={disabled}
          helperText='auto、none、required、または {"type":"function","name":"lookup_book"}'
        />
        {select("parallel", "並列ツール呼び出し", [
          ["", "モデルの既定値"],
          ["true", "許可"],
          ["false", "無効"],
        ])}
      </SettingsGroup>
      <SettingsGroup title="出力と実行方法">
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
              helperText="name と schema を指定します。"
            />
            <Button
              size="small"
              disabled={disabled || Boolean(value.schema.trim())}
              onClick={() =>
                change("schema", JSON.stringify(schemaExample, null, 2))
              }
            >
              JSON Schema の例を読み込む
            </Button>
          </>
        )}
        {select("delivery", "実行方法", [
          ["stream", "ストリーミング"],
          ["json", "一括受信"],
        ])}
      </SettingsGroup>
      <SettingsGroup title="詳細リクエスト">
        <JsonEditor
          label="詳細リクエスト JSON"
          value={value.advanced}
          onChange={(next) => change("advanced", next)}
          disabled={disabled}
          helperText='input や extra_params を指定できます。例 {"extra_params":{"seed":42}}'
        />
        <Button
          variant="outlined"
          disabled={disabled || !canCount}
          onClick={onCount}
        >
          入力トークン数を計測
        </Button>
        {inputTokens !== undefined && (
          <Alert severity="success">
            計測結果 {inputTokens.toLocaleString()} トークン
          </Alert>
        )}
      </SettingsGroup>
    </>
  );
}
