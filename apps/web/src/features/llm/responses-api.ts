import { checkResponse } from "../../lib/api";
import { sse } from "../../lib/sse";
import {
  attachmentInput,
  type JsonObject,
  jsonObject,
  objects,
} from "./responses-settings";

export type Mode = "local" | "cloud";

export async function runResponses(
  request: JsonObject,
  signal: AbortSignal,
  onEvent: (event: JsonObject) => void,
  {
    operation = false,
    multiAgent = false,
    mode = "cloud",
    count = false,
  }: {
    operation?: boolean;
    multiAgent?: boolean;
    mode?: Mode;
    count?: boolean;
  } = {},
): Promise<JsonObject> {
  const body = JSON.stringify(request);
  if (new Blob([body]).size > 64 * 1024 * 1024) {
    throw new Error(
      "リクエストが 64 MiB を超えています。添付ファイルを減らすか、新しいチャットを開始してください。",
    );
  }

  const path =
    mode === "local"
      ? `/api/llm/local/responses${count ? "/input_tokens" : ""}`
      : operation
        ? "/api/llm/cloud/operations"
        : "/api/llm/cloud";
  const response = await checkResponse(
    await fetch(path, {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        ...(multiAgent && { "X-Studio-Responses-Beta": "multi-agent" }),
      },
      body,
    }),
  );
  if (!response.headers.get("content-type")?.startsWith("text/event-stream")) {
    const result = jsonObject(await response.json());
    if (!result) throw new Error("JSON オブジェクトの応答が返りませんでした。");
    return result;
  }
  if (!response.body) throw new Error("応答を読み取れませんでした。");
  for await (const data of sse(response.body)) {
    if (data === "[DONE]") break;
    const event = jsonObject(JSON.parse(data));
    if (!event) continue;
    onEvent(event);
    if (event.type === "error" || (!event.type && event.error)) {
      throw new Error(failureMessage(event));
    }
    if (
      event.type === "response.completed" ||
      event.type === "response.incomplete" ||
      event.type === "response.failed" ||
      event.type === "response.cancelled"
    ) {
      const result = jsonObject(event.response);
      if (result) return result;
    }
  }
  throw new Error(
    mode === "local"
      ? "生成結果の受信が途中で終了しました。"
      : "生成結果の受信が途中で終了しました。保存したレスポンスは ID で取得できます。",
  );
}

export function failureMessage(result: JsonObject) {
  const message = jsonObject(result.error)?.message ?? result.message;
  return typeof message === "string"
    ? message
    : "生成中にエラーが発生しました。";
}

export function responseText(result: JsonObject, mode: Mode = "cloud") {
  const output = objects(result.output);
  const parts = output.flatMap((item) =>
    item.type === "message" ? objects(item.content) : [],
  );
  return {
    content: parts
      .map((part) =>
        typeof part.text === "string"
          ? part.text
          : typeof part.refusal === "string"
            ? part.refusal
            : "",
      )
      .join("\n"),
    reasoning: output
      .flatMap((item) =>
        mode === "local" && item.type === "reasoning"
          ? objects(item.content)
          : objects(item.summary),
      )
      .map((part) => (typeof part.text === "string" ? part.text : ""))
      .filter(Boolean)
      .join("\n\n"),
  };
}

function statelessOutput(
  result: JsonObject,
  mode: Mode,
  preserveThinking: boolean,
) {
  if (result.status === "failed" || result.status === "cancelled") return [];
  return objects(result.output).flatMap((item) => {
    if (item.type === "reasoning") {
      if (mode === "local") {
        return preserveThinking && objects(item.content).length
          ? [{ type: "reasoning", summary: [], content: item.content }]
          : [];
      }
      if (!item.encrypted_content) return [];
    }
    if (item.type === "message") {
      return [{ type: "message", role: "assistant", content: item.content }];
    }
    return [item];
  });
}

export async function createResponseRequest({
  options,
  prompt,
  attachments,
  imageDetail,
  messages,
  outputs,
  mode,
}: {
  options: JsonObject;
  prompt: string;
  attachments: File[];
  imageDetail: string;
  messages: {
    role: string;
    content: string;
    reasoning?: string;
    responseInput?: JsonObject[];
    customInput?: boolean;
    response?: JsonObject;
  }[];
  outputs?: JsonObject[];
  mode: Mode;
}) {
  const customInput = "input" in options && !outputs;
  const input = options.input;
  let userInput: JsonObject[];
  if (outputs) {
    userInput = outputs;
  } else if (customInput) {
    if (prompt || attachments.length) {
      throw new Error(
        "詳細リクエストで input を指定する場合は、メッセージと添付を空にしてください。",
      );
    }
    userInput =
      typeof input === "string"
        ? [{ role: "user", content: input }]
        : objects(input);
  } else if (attachments.length) {
    const parts = await Promise.all(
      attachments.map((file) =>
        attachmentInput(file, imageDetail, mode === "local"),
      ),
    );
    userInput = [
      {
        role: "user",
        content: [
          ...(prompt ? [{ type: "input_text", text: prompt }] : []),
          ...parts,
        ],
      },
    ];
  } else {
    userInput = prompt ? [{ role: "user", content: prompt }] : [];
  }
  if (
    !userInput.length &&
    !options.previous_response_id &&
    !options.conversation &&
    !customInput
  ) {
    throw new Error(
      "メッセージ、添付ファイル、または詳細リクエストの input を指定してください。",
    );
  }

  const lastResponse = messages.at(-1)?.response;
  const nextOptions = { ...options };
  if (outputs && nextOptions.tool_choice !== "none")
    nextOptions.tool_choice = "auto";
  if (
    mode === "cloud" &&
    outputs &&
    !options.conversation &&
    lastResponse?.store === true &&
    typeof lastResponse.id === "string"
  ) {
    nextOptions.previous_response_id = lastResponse.id;
  }

  let history: JsonObject[] = [];
  const preserveThinking =
    jsonObject(jsonObject(options.extra_params)?.chat_template_kwargs)
      ?.preserve_thinking !== false;
  if (
    !customInput &&
    !nextOptions.previous_response_id &&
    !options.conversation
  ) {
    const contextStart =
      mode === "local"
        ? Math.max(
            0,
            messages.findLastIndex((message) => message.customInput),
          )
        : 0;
    history = messages.slice(contextStart).flatMap((message) => {
      if (message.responseInput) return message.responseInput;
      if (message.response)
        return statelessOutput(message.response, mode, preserveThinking);
      if (mode === "local" && message.role === "assistant") {
        return [
          ...(preserveThinking && message.reasoning
            ? [
                {
                  type: "reasoning",
                  summary: [],
                  content: [
                    { type: "reasoning_text", text: message.reasoning },
                  ],
                },
              ]
            : []),
          ...(message.content
            ? [{ type: "message", role: "assistant", content: message.content }]
            : []),
        ];
      }
      return message.content
        ? [{ role: message.role, content: message.content }]
        : [];
    });
  } else if (
    outputs &&
    nextOptions.previous_response_id &&
    nextOptions.previous_response_id !== lastResponse?.id &&
    lastResponse
  ) {
    // An unstored response can be replayed after its stored parent.
    history = [
      ...(messages.at(-2)?.responseInput ?? []),
      ...statelessOutput(lastResponse, mode, preserveThinking),
    ];
  }

  const request: JsonObject = {
    ...nextOptions,
    input: customInput ? input : [...history, ...userInput],
  };
  return { request, userInput, customInput };
}
