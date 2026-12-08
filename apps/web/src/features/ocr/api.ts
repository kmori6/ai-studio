import { checkResponse } from "../../lib/api";

export type Block = {
  id: number;
  label: string;
  text: string;
  bounds: [number, number, number, number];
};

export type OcrResult = {
  page: number;
  pages: number;
  width: number;
  height: number;
  preview: string;
  blocks: Block[];
  markdown: string;
};

export async function parseDocument(
  file: File,
  page: number,
  signal: AbortSignal,
): Promise<OcrResult> {
  const body = new FormData();
  body.set("file", file);
  body.set("page", String(page));
  const response = await checkResponse(
    await fetch("/api/ocr/parse", { method: "POST", body, signal }),
  );
  return response.json();
}

const blockLabels: Record<string, string> = {
  abstract: "概要",
  algorithm: "アルゴリズム",
  aside_text: "補足",
  chart: "グラフ",
  content: "目次",
  doc_title: "文書タイトル",
  display_formula: "数式",
  figure_title: "図の見出し",
  footer: "フッター",
  footer_image: "フッター画像",
  footnote: "脚注",
  formula_number: "数式番号",
  header: "ヘッダー",
  header_image: "ヘッダー画像",
  image: "画像",
  inline_formula: "数式",
  number: "番号",
  paragraph_title: "見出し",
  reference: "参考文献",
  reference_content: "参考文献",
  seal: "印影",
  table: "表",
  text: "本文",
  vertical_text: "縦書き本文",
  vision_footnote: "図表の注記",
};

export function blockLabel(label: string) {
  return blockLabels[label] ?? label;
}
