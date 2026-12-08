import { checkResponse } from "../../lib/api";

export const mediaKinds = ["image", "audio", "video"] as const;
export type MediaKind = (typeof mediaKinds)[number];
export type EmbeddingInput = { text: string } & Partial<
  Record<MediaKind, File>
>;
export const modalityLabels = { image: "画像", audio: "音声", video: "動画" };

export const sizes = [768, 512, 256, 128] as const;
export type Dimension = (typeof sizes)[number];

export const purposes = {
  plain: "指定なし",
  query: "検索クエリ",
  document: "検索対象",
  similarity: "類似度比較",
} as const;
export type Purpose = keyof typeof purposes;

export type Embedding = {
  vector: number[];
  dimensions: Dimension;
  tokens: number;
  purpose: Purpose;
};

export function hasInput(input: EmbeddingInput) {
  return Boolean(input.text.trim() || mediaKinds.some((kind) => input[kind]));
}

export async function encode(
  input: EmbeddingInput,
  dimensions: Dimension,
  purpose: Purpose,
  signal: AbortSignal,
): Promise<Embedding> {
  const body = new FormData();
  body.set("text", input.text);
  body.set("purpose", purpose);
  body.set("dimensions", String(dimensions));
  let total = 0;
  for (const kind of mediaKinds) {
    const file = input[kind];
    if (!file) continue;
    if (!file.size || file.size > 32 * 1024 * 1024) {
      throw new Error(
        `${modalityLabels[kind]}は 32 MB 以下のファイルを選んでください。`,
      );
    }
    total += file.size;
    body.set(kind, file);
  }
  if (total > 64 * 1024 * 1024) {
    throw new Error("添付ファイルは合計64 MB以下にしてください。");
  }
  const response = await checkResponse(
    await fetch("/api/embedding/encode", { method: "POST", body, signal }),
  );
  return response.json();
}
