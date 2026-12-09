import type { DecisionSettings, FormatId } from "./decision-formats";

type Option = { label: string; description: string };

export function buildQuestion(
  format: FormatId,
  instructions: string,
  settings: DecisionSettings,
) {
  if (!instructions.trim()) throw new Error("質問を入力してください。");

  let options: Option[] = [];
  if (format === "predicate") {
    options = [
      { label: "Yes", description: settings.yes.trim() },
      { label: "No", description: settings.no.trim() },
    ];
  } else {
    options = settings.criteria
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const split = line.search(/[:：]/);
        return split < 0
          ? { label: line, description: "" }
          : {
              label: line.slice(0, split).trim(),
              description: line.slice(split + 1).trim(),
            };
      });
    if (
      options.length < 2 ||
      options.length > 20 ||
      options.some(({ label }) => !label) ||
      new Set(options.map(({ label }) => label)).size !== options.length
    ) {
      throw new Error("名前が異なる候補を2〜20件入力してください。");
    }
  }
  if (
    options.some(
      ({ label, description }) => label.length > 80 || description.length > 300,
    )
  ) {
    throw new Error("候補名は80文字、説明は300文字以内です。");
  }
  return {
    type: format,
    instructions: instructions.trim(),
    options,
    rules: settings.rules.trim(),
    context: settings.context.trim(),
  };
}

type Question = ReturnType<typeof buildQuestion>;
type OptionProbability = { option: string; probability: number };
export type DecisionResponse = {
  answers: {
    decision: {
      type: FormatId;
      selected: string[];
      probabilities: OptionProbability[];
    };
  };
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
  const answer =
    isRecord(data) && isRecord(data.answers) ? data.answers.decision : null;
  if (
    !isRecord(answer) ||
    (answer.type !== "predicate" &&
      answer.type !== "choice" &&
      answer.type !== "multiple") ||
    !Array.isArray(answer.selected) ||
    !answer.selected.every(
      (value: unknown): value is string => typeof value === "string",
    ) ||
    !Array.isArray(answer.probabilities) ||
    !answer.probabilities.every(
      (value: unknown): value is OptionProbability =>
        isRecord(value) &&
        typeof value.option === "string" &&
        typeof value.probability === "number",
    )
  ) {
    throw new Error("判定結果を読み取れませんでした。もう一度試してください。");
  }
  return {
    answers: {
      decision: {
        type: answer.type,
        selected: answer.selected,
        probabilities: answer.probabilities,
      },
    },
  };
}
