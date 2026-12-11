import {
  Alert,
  Box,
  Button,
  Link,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useState } from "react";
import type { Mode } from "./responses-api";
import { type JsonObject, jsonObject, objects } from "./responses-settings";

export function JsonDetails({ title, data }: { title: string; data: unknown }) {
  const [open, setOpen] = useState(false);
  return (
    <Box
      component="details"
      onToggle={(event) => setOpen(event.currentTarget.open)}
      sx={{ minWidth: 0 }}
    >
      <Typography
        component="summary"
        variant="body2"
        sx={{ cursor: "pointer" }}
      >
        {title}
      </Typography>
      {open && (
        <Box
          component="pre"
          tabIndex={0}
          sx={{
            maxHeight: 340,
            overflow: "auto",
            fontSize: "0.75rem",
            whiteSpace: "pre-wrap",
            overflowWrap: "anywhere",
            my: 0.75,
          }}
        >
          {JSON.stringify(data, null, 2)}
        </Box>
      )}
    </Box>
  );
}

function sourceUrl(value: unknown) {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch {
    // Render only absolute web links from upstream annotations.
  }
  return undefined;
}

export function ResponseDetails({
  result,
  request,
  events,
  onContinue,
  disabled,
  mode = "cloud",
}: {
  result: JsonObject;
  request?: JsonObject;
  events?: JsonObject[];
  onContinue?: (outputs: JsonObject[]) => void;
  disabled: boolean;
  mode?: Mode;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [contentParts, setContentParts] = useState<Record<string, boolean>>({});
  const [outputError, setOutputError] = useState("");
  const output = objects(result.output);
  const usage = jsonObject(result.usage);
  const images = output.filter(
    (item) =>
      item.type === "image_generation_call" && typeof item.result === "string",
  );
  const calls = output.filter(
    (item) => !["message", "reasoning"].includes(String(item.type)),
  );
  const annotations = output.flatMap((item) =>
    objects(item.content).flatMap((part) => objects(part.annotations)),
  );
  const sources = new Map<string, string>();
  for (const annotation of annotations) {
    const url = sourceUrl(annotation.url);
    if (url)
      sources.set(
        url,
        typeof annotation.title === "string" ? annotation.title : url,
      );
  }
  const manualCalls = output.flatMap((item) =>
    ((item.type === "function_call" || item.type === "custom_tool_call") &&
      typeof item.call_id === "string") ||
    (item.type === "mcp_approval_request" && typeof item.id === "string")
      ? [{ item, id: String(item.call_id ?? item.id) }]
      : [],
  );
  const incomplete = jsonObject(result.incomplete_details)?.reason;
  const status = typeof result.status === "string" ? result.status : "";
  const background = status === "queued" || status === "in_progress";

  function submitOutputs() {
    try {
      const outputs = manualCalls.map(({ item, id }) => {
        if (item.type === "mcp_approval_request") {
          return {
            type: "mcp_approval_response",
            approval_request_id: id,
            approve: values[id] === "true",
          };
        }
        let output: unknown = values[id];
        if (mode === "local" && contentParts[id]) {
          const parsed: unknown = JSON.parse(values[id]);
          const parts = objects(parsed);
          if (
            !Array.isArray(parsed) ||
            !parts.length ||
            parsed.length !== parts.length ||
            !parts.every(
              (part) =>
                (part.type === "input_text" && typeof part.text === "string") ||
                (part.type === "input_image" &&
                  typeof part.image_url === "string"),
            )
          )
            throw new Error();
          output = parts;
        }
        return {
          type:
            item.type === "custom_tool_call"
              ? "custom_tool_call_output"
              : "function_call_output",
          call_id: id,
          output,
        };
      });
      setOutputError("");
      onContinue?.(outputs);
    } catch {
      setOutputError(
        "戻り値には input_text または input_image の JSON 配列を入力してください。",
      );
    }
  }

  return (
    <Stack spacing={0.75} sx={{ overflowWrap: "anywhere" }}>
      {background && (
        <Alert severity="info">
          バックグラウンドで実行中です。「レスポンス操作」から状態と結果を取得できます。
        </Alert>
      )}
      {status === "cancelled" && (
        <Alert severity="info">生成をキャンセルしました。</Alert>
      )}
      {status === "incomplete" && (
        <Alert severity="info">
          出力が途中で終了しました
          {typeof incomplete === "string" ? `（${incomplete}）` : "。"}
        </Alert>
      )}
      {images.map((item) => (
        <Box
          key={String(item.id)}
          component="img"
          alt="生成画像"
          src={`data:image/${["png", "jpeg", "webp"].includes(String(item.output_format)) ? item.output_format : "png"};base64,${item.result}`}
          sx={{
            maxWidth: "100%",
            maxHeight: 480,
            objectFit: "contain",
            alignSelf: "start",
            borderRadius: 1,
          }}
        />
      ))}
      {sources.size > 0 && (
        <Stack spacing={0.25}>
          <Typography variant="caption" sx={{ fontWeight: 700 }}>
            出典
          </Typography>
          {[...sources].map(([url, title]) => (
            <Link
              key={url}
              href={url}
              target="_blank"
              rel="noreferrer"
              variant="body2"
            >
              {title}
            </Link>
          ))}
        </Stack>
      )}
      {calls.length > 0 && (
        <JsonDetails
          title={`ツール呼び出し · ${calls.length} 件`}
          data={calls}
        />
      )}
      {onContinue && manualCalls.length > 0 && (
        <Stack spacing={1} sx={{ pt: 0.5 }}>
          {manualCalls.map(({ item, id }) => (
            <Stack key={id} spacing={0.5}>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                {String(item.name ?? item.type)}
              </Typography>
              <JsonDetails
                title="呼び出しの引数"
                data={item.arguments ?? item.input}
              />
              {item.type === "mcp_approval_request" ? (
                <TextField
                  select
                  size="small"
                  label="MCP 呼び出しの承認"
                  value={values[id] ?? ""}
                  disabled={disabled}
                  onChange={(event) =>
                    setValues({ ...values, [id]: event.target.value })
                  }
                  slotProps={{
                    select: { native: true },
                    inputLabel: { shrink: true },
                  }}
                >
                  <option value="">選択してください</option>
                  <option value="true">許可</option>
                  <option value="false">拒否</option>
                </TextField>
              ) : (
                <>
                  {mode === "local" && (
                    <TextField
                      select
                      label={`${String(item.name)} の戻り値形式`}
                      size="small"
                      value={contentParts[id] ? "parts" : "text"}
                      disabled={disabled}
                      onChange={(event) => {
                        setContentParts({
                          ...contentParts,
                          [id]: event.target.value === "parts",
                        });
                        setOutputError("");
                      }}
                      slotProps={{
                        select: { native: true },
                        inputLabel: { shrink: true },
                      }}
                    >
                      <option value="text">テキスト</option>
                      <option value="parts">
                        テキスト・メディアの JSON 配列
                      </option>
                    </TextField>
                  )}
                  <TextField
                    label={`${String(item.name ?? "ツール")} の戻り値`}
                    size="small"
                    multiline
                    minRows={2}
                    maxRows={6}
                    value={values[id] ?? ""}
                    disabled={disabled}
                    helperText={
                      contentParts[id]
                        ? '例 [{"type":"input_image","image_url":"https://example.com/image.png"}]'
                        : undefined
                    }
                    onChange={(event) => {
                      setValues({ ...values, [id]: event.target.value });
                      setOutputError("");
                    }}
                  />
                </>
              )}
            </Stack>
          ))}
          <Button
            variant="outlined"
            size="small"
            disabled={
              disabled || manualCalls.some(({ id }) => !values[id]?.trim())
            }
            onClick={submitOutputs}
          >
            ツールの結果を送信
          </Button>
          {outputError && <Alert severity="error">{outputError}</Alert>}
        </Stack>
      )}
      {usage && (
        <Typography variant="caption" color="text.secondary">
          入力 {String(usage.input_tokens ?? "—")} · 出力{" "}
          {String(usage.output_tokens ?? "—")} トークン
          {typeof jsonObject(usage.output_tokens_details)?.reasoning_tokens ===
            "number" &&
            ` · 推論 ${jsonObject(usage.output_tokens_details)?.reasoning_tokens}`}
        </Typography>
      )}
      {typeof result.id === "string" && (
        <Typography variant="caption" color="text.secondary">
          {result.id}
        </Typography>
      )}
      {request && (
        <JsonDetails title="送信したリクエスト JSON" data={request} />
      )}
      <JsonDetails title="レスポンス JSON" data={result} />
      {Boolean(events?.length) && (
        <JsonDetails title="ストリーミングイベント" data={events} />
      )}
    </Stack>
  );
}
