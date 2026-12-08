import {
  type DecisionSettings,
  type DecisionType,
  type FormatId,
  formats,
} from "./decision-formats";

export type Question = {
  type: DecisionType;
  instructions: string;
  criteria?: Record<string, string> | string[];
  multiple?: true;
  range?: [number, number];
  step?: number;
  max?: number;
};

export function buildQuestion(
  format: FormatId,
  instructions: string,
  settings: DecisionSettings,
): Question {
  if (!instructions.trim()) throw new Error("質問を入力してください。");

  const spec: Question = {
    type: formats[format].type,
    instructions: instructions.trim(),
  };
  if (format === "choice" || format === "multiple" || format === "score") {
    const lines = settings.criteria
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    if (format === "score") {
      if (
        lines.length < 2 ||
        lines.length > 10 ||
        new Set(lines).size !== lines.length
      ) {
        throw new Error("異なる評価段階を低い順に2〜10個入力してください。");
      }
      spec.criteria = lines;
    } else {
      const options = Object.fromEntries(
        lines.map((line) => {
          const separator = line.search(/[:：]/);
          if (separator < 0) return [line, line];
          const name = line.slice(0, separator).trim();
          if (!name)
            throw new Error("「候補名: 説明」の形式で入力してください。");
          return [name, line.slice(separator + 1).trim() || name];
        }),
      );
      if (
        Object.keys(options).length < 2 ||
        Object.keys(options).length !== lines.length
      ) {
        throw new Error("名前が異なる候補を2つ以上入力してください。");
      }
      spec.criteria = options;
      if (format === "multiple") spec.multiple = true;
    }
  }

  if (format === "noul" && (settings.yes.trim() || settings.no.trim())) {
    if (!settings.yes.trim() || !settings.no.trim()) {
      throw new Error(
        "Yes と No の条件を両方入力するか、両方空欄にしてください。",
      );
    }
    spec.criteria = { true: settings.yes.trim(), false: settings.no.trim() };
  }
  if (format === "estimate") {
    const low = Number(settings.low);
    const high = Number(settings.high);
    const width = high - low;
    if (
      !settings.low.trim() ||
      !settings.high.trim() ||
      !Number.isFinite(width) ||
      width <= 0
    ) {
      throw new Error("最大値は最小値より大きい数値にしてください。");
    }
    spec.range = [low, high];
    if (settings.step.trim()) {
      const step = Number(settings.step);
      const count = width / step;
      if (
        step <= 0 ||
        !Number.isFinite(count) ||
        count < 1 ||
        Math.abs(count - Math.round(count)) > 1e-9 * count
      ) {
        throw new Error(
          "刻み幅には、範囲を等分できる正の値を指定してください。",
        );
      }
      spec.step = step;
    }
  }
  if (format === "boxes" && settings.max.trim()) {
    const max = Number(settings.max);
    if (!Number.isInteger(max) || max < 1 || max > 16) {
      throw new Error("最大件数は1〜16の整数にしてください。");
    }
    spec.max = max;
  }
  return spec;
}

export type DecisionResponse = Record<string, unknown> & {
  answers: { decision: Record<string, unknown> };
};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export async function requestDecision(
  state: string,
  question: Question,
  file: File | null,
): Promise<DecisionResponse> {
  const form = new FormData();
  form.append("state", state);
  form.append("question", JSON.stringify(question));
  if (file) form.append("file", file);

  let response: Response;
  try {
    response = await fetch("/api/decide", { method: "POST", body: form });
  } catch {
    throw new Error(
      "API に接続できません。起動を確認して、もう一度試してください。",
    );
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      isRecord(data) && typeof data.detail === "string"
        ? data.detail
        : "判定できませんでした。API の起動を確認して、もう一度試してください。",
    );
  }
  if (
    !isRecord(data) ||
    !isRecord(data.answers) ||
    !isRecord(data.answers.decision)
  ) {
    throw new Error("判定結果を読み取れませんでした。もう一度試してください。");
  }
  return {
    ...data,
    answers: { ...data.answers, decision: data.answers.decision },
  };
}
