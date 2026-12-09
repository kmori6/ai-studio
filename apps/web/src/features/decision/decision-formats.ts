export type InputMode = "text" | "audio" | "image";

export type DecisionSettings = {
  criteria: string;
  yes: string;
  no: string;
  rules: string;
  context: string;
};

export type Example = {
  title: string;
  expected: string;
  question: string;
  state?: string;
  file?: { mode: "audio" | "image"; name: string; mime: string };
  settings?: Partial<DecisionSettings>;
};

type Format = { label: string; guide: string; example: Example };

export const formats = {
  predicate: {
    label: "Yes / No",
    guide: "質問に対して、Yes と No それぞれの確率を返します。",
    example: {
      title: "観測台の点検記録を確認",
      state:
        "Strong wind postponed the rooftop inspection. The basement humidity sensor was replaced as planned.",
      question: "Was the rooftop inspection postponed?",
      expected: "Yes",
    },
  },
  choice: {
    label: "1つ選ぶ",
    guide:
      "2〜20件の候補から最も当てはまる1件を選びます。確率の合計は約100%です。",
    example: {
      title: "工房の合図を聞き分ける",
      file: { mode: "audio", name: "workshop-taps.wav", mime: "audio/wav" },
      question: "Which sound is heard in this clip?",
      expected: "Tapping",
      settings: {
        criteria:
          "Tapping: Short, distinct knocks on a hard surface\nSpeech: A person speaking\nMusic: A sustained melody",
      },
    },
  },
  multiple: {
    label: "複数選ぶ",
    guide:
      "2〜20件の候補を個別に判定します。該当確率が50%以上の候補を表示します。",
    example: {
      title: "見本板にある図形を選ぶ",
      file: { mode: "image", name: "marker-board.png", mime: "image/png" },
      question: "Which shapes appear on the board?",
      expected: "Orange triangle・Green diamond・Purple circle",
      settings: {
        criteria: "Orange triangle\nGreen diamond\nPurple circle\nBlue star",
      },
    },
  },
} satisfies Record<string, Format>;

export type FormatId = keyof typeof formats;

export function decisionSettings(example?: Example): DecisionSettings {
  return {
    criteria: "",
    yes: "",
    no: "",
    rules: "",
    context: "",
    ...example?.settings,
  };
}
