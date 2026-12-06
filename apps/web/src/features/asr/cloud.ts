import { checkResponse } from "../../lib/api";
import { openPcmSession } from "../../lib/pcm-session";
import type { Transcript } from "./api";

export type CloudSettings = {
  prompt: string;
  keywords: string;
  languages: string;
  delay: "minimal" | "low" | "medium" | "high" | "xhigh";
};

export const cloudDefaults: CloudSettings = {
  prompt: "",
  keywords: "",
  languages: "",
  delay: "medium",
};

function hints(settings: CloudSettings) {
  const keywords = settings.keywords
    .split("\n")
    .map((value) => value.trim())
    .filter(Boolean);
  const languages = settings.languages
    .toLowerCase()
    .split(/[\s,、]+/)
    .filter(Boolean);
  if (
    keywords.length > 30 ||
    keywords.some((word) => word.length > 120 || /[<>]/.test(word))
  ) {
    throw new Error(
      "キーワードは30行・1行120文字までです。山括弧は使えません。",
    );
  }
  if (
    languages.length > 10 ||
    languages.some(
      (language) => !/^(?:[a-z]{2,3}|zh-(?:cn|tw|hk))$/.test(language),
    )
  ) {
    throw new Error("言語コードは ja, en のように10個まで入力してください。");
  }
  return {
    prompt: settings.prompt.trim(),
    keywords,
    languages,
    delay: settings.delay,
  };
}

export async function transcribeCloud(
  file: File,
  settings: CloudSettings,
  signal: AbortSignal,
): Promise<Transcript> {
  if (file.size > 25_000_000)
    throw new Error("音声ファイルは 25 MB 以下にしてください。");
  const body = new FormData();
  body.set("file", file);
  body.set("settings", JSON.stringify(hints(settings)));
  const response = await checkResponse(
    await fetch("/api/asr/cloud/transcribe", { method: "POST", body, signal }),
  );
  const result = (await response.json()) as {
    text: string;
    languages?: { code: string }[];
  };
  return {
    text: result.text,
    language: result.languages?.map(({ code }) => code).join(", "),
  };
}

export function openCloudStream(
  settings: CloudSettings,
  signal: AbortSignal,
  onPartial: (delta: string) => void,
  onFinal: (text: string) => void,
) {
  return openPcmSession(
    "/api/asr/cloud/stream",
    JSON.stringify(hints(settings)),
    signal,
    onPartial,
    onFinal,
  );
}
