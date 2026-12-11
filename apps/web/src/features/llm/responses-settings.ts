export const cloudModels = {
  "gpt-6.2-sol": "GPT-6.2 Sol",
  "gpt-6.1-terra": "GPT-6.1 Terra",
  "gpt-6-luna": "GPT-6 Luna",
} as const;

export type CloudModel = keyof typeof cloudModels;
export type JsonObject = Record<string, unknown>;

export const initialCloudSettings = {
  effort: "",
  summary: "",
  context: "",
  verbosity: "",
  format: "text",
  schema: "",
  maxOutput: "",
  maxTools: "",
  temperature: "",
  topP: "",
  truncation: "",
  tier: "",
  web: "off",
  webContext: "",
  domains: "",
  tools: "",
  toolChoice: "",
  parallel: "",
  imageDetail: "",
  store: false,
  delivery: "stream",
  advanced: "",
  multiAgent: false,
};

export type CloudSettings = typeof initialCloudSettings;

export function jsonObject(value: unknown): JsonObject | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonObject)
    : undefined;
}

export function parseObject(source: string, label: string): JsonObject {
  try {
    const result = jsonObject(JSON.parse(source || "{}"));
    if (result) return result;
  } catch {
    // The same message covers invalid JSON and a non-object root.
  }
  throw new Error(`${label}に JSON オブジェクトを入力してください。`);
}

export function clearRequestContext<T extends { advanced: string }>(
  settings: T,
): T {
  const source = settings.advanced.trim();
  if (!source) return settings;
  try {
    const options = jsonObject(JSON.parse(source));
    if (!options) return settings;
    const { input, previous_response_id, conversation, ...rest } = options;
    if (
      input === undefined &&
      previous_response_id === undefined &&
      conversation === undefined
    ) {
      return settings;
    }
    return {
      ...settings,
      advanced: Object.keys(rest).length ? JSON.stringify(rest, null, 2) : "",
    };
  } catch {
    return settings;
  }
}

export function objects(value: unknown): JsonObject[] {
  return Array.isArray(value)
    ? value.flatMap((item) => {
        const object = jsonObject(item);
        return object ? [object] : [];
      })
    : [];
}

export function parseTools(source: string): JsonObject[] {
  if (!source.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(source);
    const tools = objects(parsed);
    if (Array.isArray(parsed) && parsed.length === tools.length) return tools;
  } catch {
    // Report invalid JSON and an invalid array with the same message.
  }
  throw new Error("ツール定義に JSON オブジェクトの配列を入力してください。");
}

export function parseToolChoice(source: string) {
  const choice = source.trim();
  return ["auto", "none", "required"].includes(choice)
    ? choice
    : parseObject(choice, "ツール選択");
}

export function outputFormat(format: string, schema: string) {
  return format === "json_schema"
    ? { type: format, ...parseObject(schema, "JSON Schema の設定") }
    : { type: format };
}

function number(
  value: string,
  min: number,
  max: number,
  label: string,
  integer = false,
) {
  const result = Number(value);
  if (
    !Number.isFinite(result) ||
    result < min ||
    result > max ||
    (integer && !Number.isInteger(result))
  ) {
    throw new Error(
      `${label}は ${min}〜${max} の${integer ? "整数" : "数値"}を入力してください。`,
    );
  }
  return result;
}

export function responseSettings(
  model: CloudModel,
  settings: CloudSettings,
  instructions: string,
) {
  const options: JsonObject = {
    model,
    store: settings.store || settings.delivery === "background",
    stream: settings.delivery === "stream",
  };
  if (instructions) options.instructions = instructions;
  if (settings.delivery === "background") options.background = true;

  const reasoning = {
    ...(settings.effort && { effort: settings.effort }),
    ...(settings.summary && { summary: settings.summary }),
    ...(settings.context && { context: settings.context }),
  };
  if (Object.keys(reasoning).length) options.reasoning = reasoning;
  const include = ["reasoning.encrypted_content"];

  const text: JsonObject = {};
  if (settings.verbosity) text.verbosity = settings.verbosity;
  if (settings.format !== "text")
    text.format = outputFormat(settings.format, settings.schema);
  if (Object.keys(text).length) options.text = text;

  if (settings.maxOutput)
    options.max_output_tokens = number(
      settings.maxOutput,
      16,
      128_000,
      "最大出力トークン",
      true,
    );
  if (settings.maxTools)
    options.max_tool_calls = number(
      settings.maxTools,
      1,
      Number.MAX_SAFE_INTEGER,
      "組み込みツール呼び出し上限",
      true,
    );
  if (settings.temperature)
    options.temperature = number(settings.temperature, 0, 2, "Temperature");
  if (settings.topP) options.top_p = number(settings.topP, 0, 1, "Top P");
  if (settings.truncation) options.truncation = settings.truncation;
  if (settings.tier) options.service_tier = settings.tier;

  let tools = parseTools(settings.tools);
  if (settings.web !== "off") {
    const domains = settings.domains.split(/[\s,]+/).filter(Boolean);
    tools = [
      {
        type: "web_search",
        external_web_access: !settings.web.endsWith("cache"),
        ...(settings.webContext && {
          search_context_size: settings.webContext,
        }),
        ...(domains.length && { filters: { allowed_domains: domains } }),
      },
      ...tools,
    ];
    include.push("web_search_call.action.sources");
  }
  options.include = include;
  if (tools.length) options.tools = tools;
  if (settings.parallel)
    options.parallel_tool_calls = settings.parallel === "true";
  if (settings.toolChoice.trim()) {
    options.tool_choice = parseToolChoice(settings.toolChoice);
  } else if (settings.web.startsWith("required")) {
    options.tool_choice = { type: "web_search" };
  }
  return {
    ...options,
    ...parseObject(settings.advanced.trim(), "詳細リクエスト"),
  };
}

export const maxUploadBytes = 40 * 1024 * 1024;
const supportedImages = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

const localMediaTypes = new Set([
  ...supportedImages,
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);

export const localMediaAccept = [...localMediaTypes].join(",");

export function isLocalMedia(file: File) {
  return localMediaTypes.has(file.type);
}

export async function attachmentInput(
  file: File,
  imageDetail: string,
  local: boolean,
) {
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () =>
      reject(new Error(`${file.name} を読み込めませんでした。`));
    reader.readAsDataURL(file);
  });
  // llama.cpp's Responses adapter decodes the media bytes passed through input_image.
  if (local ? isLocalMedia(file) : supportedImages.has(file.type)) {
    return {
      type: "input_image",
      image_url: data,
      ...(imageDetail && { detail: imageDetail }),
    };
  }
  return { type: "input_file", filename: file.name, file_data: data };
}
