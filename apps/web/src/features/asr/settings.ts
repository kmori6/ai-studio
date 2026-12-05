export type Mode = "streaming" | "offline";

export type Settings = {
  language: string;
  right_context: number;
  endpointing: boolean;
  silence_ms: number;
  punctuation: boolean;
  timestamps: boolean;
  phrases: string;
  boost: number;
};

export const defaultSettings: Settings = {
  language: "ja-JP",
  right_context: 3,
  endpointing: false,
  silence_ms: 800,
  punctuation: true,
  timestamps: false,
  phrases: "",
  boost: 3,
};

export const contextOptions = [
  { frames: 0, milliseconds: 80 },
  { frames: 1, milliseconds: 160 },
  { frames: 3, milliseconds: 320 },
  { frames: 6, milliseconds: 560 },
  { frames: 13, milliseconds: 1120 },
];

const localeGroups = [
  {
    name: "実用推奨",
    codes:
      "ja-JP en-US en-GB es-US es-ES fr-FR fr-CA it-IT pt-BR pt-PT nl-NL de-DE tr-TR ru-RU ar-AR hi-IN ko-KR vi-VN uk-UA",
  },
  {
    name: "広域対応",
    codes:
      "pl-PL sv-SE cs-CZ nb-NO da-DK bg-BG fi-FI hr-HR sk-SK zh-CN hu-HU ro-RO et-EE",
  },
  {
    name: "追加学習を推奨",
    codes: "el-GR lt-LT lv-LV mt-MT sl-SI he-IL th-TH nn-NO",
  },
];
const languages = new Intl.DisplayNames(["ja"], { type: "language" });
export const languageOptions = localeGroups.map(({ name, codes }) => ({
  name,
  choices: codes.split(" ").map((code) => ({ code, name: languages.of(code) })),
}));

export const modelUrl =
  "https://huggingface.co/nvidia/nemotron-3.5-asr-streaming-0.6b";
