import { jsonPost, requestJson, type VoiceEvent } from "./voice-transport";

export type OpenaiSettings = { instructions: string; voice: string };

export async function createOpenaiAnswer(
  sdp: string,
  options: OpenaiSettings,
  signal: AbortSignal,
) {
  const answer = await requestJson<{ sdp: string }>(
    "/api/full-duplex/openai",
    signal,
    "OpenAI に接続できません。API サーバーの起動を確認してください。",
    jsonPost({ sdp, ...options }),
  );
  return answer.sdp;
}

export function parseOpenaiEvent(
  message: Record<string, unknown>,
): VoiceEvent | undefined {
  switch (message.type) {
    case "session.started":
      return { type: "ready" };
    case "session.closed":
      return { type: "ended" };
    case "session.input_transcript.delta":
    case "session.output_transcript.delta":
      if (typeof message.delta === "string") {
        return {
          type: "transcript",
          speaker:
            message.type === "session.input_transcript.delta"
              ? "user"
              : "model",
          text: message.delta,
        };
      }
      break;
    case "error": {
      const error = message.error as { message?: string } | undefined;
      return {
        type: "error",
        message:
          error?.message || "OpenAI の音声セッションでエラーが発生しました。",
      };
    }
  }
}
