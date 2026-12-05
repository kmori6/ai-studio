import { checkResponse } from "../../lib/api";

export type Mode = "local" | "cloud";
type Delta = { text?: string; reasoning?: string };

async function* sse(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return;
      pending += decoder.decode(value, { stream: true });
      let separator = /\r?\n\r?\n/.exec(pending);
      while (separator) {
        const event = pending.slice(0, separator.index);
        pending = pending.slice(separator.index + separator[0].length);
        const data = event
          .split(/\r?\n/)
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).replace(/^ /, ""))
          .join("\n");
        if (data) yield data;
        separator = /\r?\n\r?\n/.exec(pending);
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

type Event = {
  type?: string;
  delta?: string;
  error?: { message?: string };
  choices?: {
    delta?: { content?: string; reasoning_content?: string };
    finish_reason?: string | null;
  }[];
};

export async function streamChat(
  mode: Mode,
  request: object,
  signal: AbortSignal,
  onDelta: (delta: Delta) => void,
): Promise<boolean> {
  const response = await checkResponse(
    await fetch(`/api/llm/${mode}`, {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    }),
  );
  if (!response.body) throw new Error("応答を読み取れませんでした。");
  let truncated = false;
  for await (const data of sse(response.body)) {
    if (mode === "local" && data === "[DONE]") return truncated;
    const event = JSON.parse(data) as Event;
    if (
      event.error ||
      event.type === "error" ||
      event.type === "response.failed"
    ) {
      throw new Error("モデルの生成中にエラーが発生しました。");
    }
    if (mode === "local") {
      const choice = event.choices?.[0];
      if (choice?.finish_reason === "length") truncated = true;
      if (choice?.delta?.content || choice?.delta?.reasoning_content) {
        onDelta({
          text: choice.delta.content,
          reasoning: choice.delta.reasoning_content,
        });
      }
    } else {
      if (event.type === "response.completed") return false;
      if (event.type === "response.incomplete") return true;
      if (
        (event.type === "response.output_text.delta" ||
          event.type === "response.refusal.delta") &&
        typeof event.delta === "string"
      ) {
        onDelta({ text: event.delta });
      }
    }
  }
  throw new Error("生成結果の受信が途中で終了しました。");
}
