export type Reasoning = "off" | "low" | "high" | "xhigh";
type Sampling = {
  temperature: number;
  top_p: number;
  top_k: number;
  min_p: number;
  presence_penalty: number;
  repeat_penalty: number;
};

export const samplingPresets = {
  thinking: {
    temperature: 1,
    top_p: 0.95,
    top_k: 20,
    min_p: 0,
    presence_penalty: 0,
    repeat_penalty: 1,
  },
  direct: {
    temperature: 0.7,
    top_p: 0.8,
    top_k: 20,
    min_p: 0,
    presence_penalty: 1.5,
    repeat_penalty: 1,
  },
} satisfies Record<string, Sampling>;

export const samplingFields = [
  {
    key: "temperature",
    label: "Temperature",
    help: "値が高いほど回答に幅が出ます。",
    min: 0,
    max: 2,
    step: 0.05,
  },
  {
    key: "top_p",
    label: "Top P",
    help: "確率の合計がこの値に達するまでの候補に絞ります。",
    min: 0,
    max: 1,
    step: 0.01,
  },
  {
    key: "top_k",
    label: "Top K",
    help: "確率が高い順に残す候補数です。0 で無効です。",
    min: 0,
    max: 10000,
    step: 1,
  },
  {
    key: "min_p",
    label: "Min P",
    help: "最も確率の高い候補に対する相対的なしきい値です。",
    min: 0,
    max: 1,
    step: 0.01,
  },
  {
    key: "presence_penalty",
    label: "Presence penalty",
    help: "既出のトークンを再び選ぶ確率に影響します。",
    min: -2,
    max: 2,
    step: 0.1,
  },
  {
    key: "repeat_penalty",
    label: "Repetition penalty",
    help: "1 より大きいほど繰り返しを抑えます。",
    min: 0.1,
    max: 2,
    step: 0.05,
  },
] as const;

export type SamplingDraft = Record<keyof Sampling, string> & {
  reasoning_effort: Reasoning;
  preserve_thinking: boolean;
  max_tokens: string;
};

export function preset(effort: Reasoning, maxTokens = ""): SamplingDraft {
  const values = samplingPresets[effort === "off" ? "direct" : "thinking"];
  return {
    temperature: String(values.temperature),
    top_p: String(values.top_p),
    top_k: String(values.top_k),
    min_p: String(values.min_p),
    presence_penalty: String(values.presence_penalty),
    repeat_penalty: String(values.repeat_penalty),
    reasoning_effort: effort,
    preserve_thinking: true,
    max_tokens: maxTokens,
  };
}

export function parseSettings(draft: SamplingDraft) {
  for (const { key, label, min, max } of samplingFields) {
    const value = Number(draft[key]);
    if (
      !draft[key].trim() ||
      !Number.isFinite(value) ||
      value < min ||
      value > max ||
      (key === "top_k" && !Number.isInteger(value))
    ) {
      throw new Error(`${label} は ${min}〜${max} の範囲で指定してください。`);
    }
  }
  const limit = draft.max_tokens.trim() ? Number(draft.max_tokens) : null;
  if (
    limit !== null &&
    (!Number.isInteger(limit) || limit < 1 || limit > 131072)
  ) {
    throw new Error("最大出力トークンは 1〜131,072 の整数で指定してください。");
  }
  return {
    temperature: Number(draft.temperature),
    top_p: Number(draft.top_p),
    top_k: Number(draft.top_k),
    min_p: Number(draft.min_p),
    presence_penalty: Number(draft.presence_penalty),
    repeat_penalty: Number(draft.repeat_penalty),
    reasoning_effort: draft.reasoning_effort,
    preserve_thinking: draft.preserve_thinking,
    max_tokens: limit,
  };
}
