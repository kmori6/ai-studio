import { Alert, Button, TextField } from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { JsonEditor, SettingsGroup } from "./cloud-settings";
import { JsonDetails } from "./response-details";
import { runResponses } from "./responses-api";
import { type JsonObject, parseObject } from "./responses-settings";

const operations = {
  retrieve: "結果を取得",
  input_items: "入力項目を一覧",
  count: "入力トークン数を計測",
  compact: "コンテキストを圧縮",
  cancel: "バックグラウンド実行をキャンセル",
  delete: "保存済みレスポンスを削除",
  conversation_create: "会話を作成",
  conversation_retrieve: "会話を取得",
  conversation_update: "会話を更新",
  conversation_delete: "会話を削除",
  conversation_items_create: "会話に項目を追加",
  conversation_items_list: "会話の項目を一覧",
  conversation_item_retrieve: "会話の項目を取得",
  conversation_item_delete: "会話の項目を削除",
} as const;

type Operation = keyof typeof operations;

export function ResponseOperations({
  latestId,
  multiAgent,
  request,
  disabled,
  onResult,
}: {
  latestId?: string;
  multiAgent: boolean;
  request: JsonObject;
  disabled: boolean;
  onResult: (result: JsonObject) => void;
}) {
  const [operation, setOperation] = useState<Operation>("retrieve");
  const [id, setId] = useState("");
  const [conversationId, setConversationId] = useState("");
  const [itemId, setItemId] = useState("");
  const [parameters, setParameters] = useState("");
  const [result, setResult] = useState<JsonObject>();
  const [events, setEvents] = useState<JsonObject[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      active.current?.abort();
      active.current = null;
    },
    [],
  );

  const responseId = id.trim() || latestId;
  const bodyOperation = operation === "count" || operation === "compact";
  const conversationOperation = operation.startsWith("conversation_");
  const needsConversationId =
    conversationOperation && operation !== "conversation_create";
  const needsItemId = operation.startsWith("conversation_item_");
  const deletion = operation.endsWith("delete");
  const canUseParameters = operation !== "cancel" && !deletion;
  const needsResponseId = !conversationOperation && !bodyOperation;

  async function execute() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError("");
    setResult(undefined);
    setEvents([]);
    const frames: JsonObject[] = [];
    try {
      const defaults = bodyOperation
        ? Object.fromEntries(
            Object.entries(request).filter(([key]) =>
              [
                "input",
                "model",
                "instructions",
                "previous_response_id",
              ].includes(key),
            ),
          )
        : {};
      const next = await runResponses(
        {
          operation,
          response_id: needsResponseId ? responseId : undefined,
          conversation_id: needsConversationId
            ? conversationId.trim()
            : undefined,
          item_id: needsItemId ? itemId.trim() : undefined,
          parameters: canUseParameters
            ? {
                ...defaults,
                ...parseObject(parameters.trim(), "操作パラメーター"),
              }
            : {},
        },
        controller.signal,
        (event) => frames.push(event),
        { operation: true, multiAgent: multiAgent && !conversationOperation },
      );
      if (active.current !== controller) return;
      setResult(next);
      setEvents(frames);
      if (operation === "conversation_create" && typeof next.id === "string")
        setConversationId(next.id);
      if (operation === "retrieve" || operation === "cancel") onResult(next);
    } catch (cause) {
      if (active.current !== controller) return;
      setError(
        controller.signal.aborted
          ? "受信を停止しました。"
          : cause instanceof Error
            ? cause.message
            : "操作に失敗しました。",
      );
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <SettingsGroup title="レスポンス操作">
      <TextField
        select
        size="small"
        label="操作"
        value={operation}
        onChange={(event) => {
          setOperation(event.target.value as Operation);
          setParameters("");
          setError("");
          setResult(undefined);
          setEvents([]);
        }}
        disabled={busy || disabled}
        slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
      >
        {["レスポンス", "会話と項目"].map((group, index) => (
          <optgroup label={group} key={group}>
            {Object.entries(operations)
              .filter(
                ([key]) => key.startsWith("conversation_") === Boolean(index),
              )
              .map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
          </optgroup>
        ))}
      </TextField>
      {needsResponseId && (
        <TextField
          size="small"
          label="Response ID"
          value={id}
          onChange={(event) => setId(event.target.value)}
          placeholder={latestId}
          helperText={
            latestId ? "空欄の場合は直近のレスポンスを使用します。" : undefined
          }
          disabled={busy || disabled}
          slotProps={{ inputLabel: { shrink: true } }}
        />
      )}
      {needsConversationId && (
        <TextField
          size="small"
          label="Conversation ID"
          value={conversationId}
          onChange={(event) => setConversationId(event.target.value)}
          disabled={busy || disabled}
        />
      )}
      {needsItemId && (
        <TextField
          size="small"
          label="Item ID"
          value={itemId}
          onChange={(event) => setItemId(event.target.value)}
          disabled={busy || disabled}
        />
      )}
      {canUseParameters && (
        <JsonEditor
          label="操作パラメーター JSON"
          value={parameters}
          onChange={setParameters}
          disabled={busy || disabled}
          helperText={
            bodyOperation
              ? "モデルと直近の入力が初期値です。model、input などを上書きできます。"
              : conversationOperation
                ? "metadata、items、include、limit など、選択した操作のパラメーターを指定します。"
                : "limit、after、include や、受信再開用の stream、starting_after を指定できます。"
          }
        />
      )}
      {busy ? (
        <Button onClick={() => active.current?.abort()}>受信を停止</Button>
      ) : (
        <Button
          variant="outlined"
          color={deletion ? "error" : "primary"}
          disabled={
            disabled ||
            (needsResponseId && !responseId) ||
            (needsConversationId && !conversationId.trim()) ||
            (needsItemId && !itemId.trim())
          }
          onClick={execute}
        >
          {operations[operation]}
        </Button>
      )}
      {error && <Alert severity="error">{error}</Alert>}
      {typeof result?.input_tokens === "number" && (
        <Alert severity="success">入力 {result.input_tokens} トークン</Alert>
      )}
      {operation === "conversation_create" &&
        typeof result?.id === "string" && (
          <Alert severity="success">{result.id}</Alert>
        )}
      {result && <JsonDetails title="操作結果 JSON" data={result} />}
      {events.length > 0 && (
        <JsonDetails title="操作のストリーミングイベント" data={events} />
      )}
    </SettingsGroup>
  );
}
