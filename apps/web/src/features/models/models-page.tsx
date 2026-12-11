import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  LinearProgress,
  Stack,
  Typography,
} from "@mui/material";
import { useCallback, useEffect, useState } from "react";
import { checkResponse, type RuntimeState } from "../../lib/api";

type ModelState = {
  service:
    | "asr"
    | "tts"
    | "translation"
    | "text-translation"
    | "decision"
    | "full-duplex"
    | "llm"
    | "ocr"
    | "image-generation"
    | "video-generation"
    | "music-generation"
    | "diarization"
    | "embedding"
    | "speech-enhancement"
    | "speech-separation";
  id: string;
  label: string;
  bytes: number;
  stored: boolean;
  downloaded_bytes: number | null;
  partial_bytes: number;
  runtime: RuntimeState;
};

type Action = "download" | "delete" | "start" | "stop";
const actions = {
  download: {
    method: "POST",
    url: (service: ModelState["service"]) => `/api/models/${service}`,
    complete: "モデルを保存しました。",
  },
  delete: {
    method: "DELETE",
    url: (service: ModelState["service"]) => `/api/models/${service}`,
    complete: "モデルを削除しました。",
  },
  start: {
    method: "POST",
    url: (service: ModelState["service"]) => `/api/${service}/runtime`,
    complete: "モデルを起動しました。",
  },
  stop: {
    method: "DELETE",
    url: (service: ModelState["service"]) => `/api/${service}/runtime`,
    complete: "GPU を解放しました。",
  },
};
const megabytes = new Intl.NumberFormat("ja-JP", {
  maximumFractionDigits: 1,
  style: "unit",
  unit: "megabyte",
});

export function ModelsPage() {
  const [models, setModels] = useState<ModelState[] | null>(null);
  const [offline, setOffline] = useState(false);
  const [action, setAction] = useState<ModelState["service"] | null>(null);
  const [cancelling, setCancelling] = useState<ModelState["service"] | null>(
    null,
  );
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirm, setConfirm] = useState<ModelState | null>(null);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const reply = await checkResponse(await fetch("/api/models", { signal }));
      const state = (await reply.json()) as ModelState[];
      if (!signal?.aborted) {
        setModels(state);
        setOffline(false);
      }
    } catch {
      if (!signal?.aborted) setOffline(true);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    const timer = window.setInterval(
      () => void refresh(controller.signal),
      1200,
    );
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [refresh]);

  async function apply(next: Action, model: ModelState) {
    const request = actions[next];
    setConfirm(null);
    setAction(model.service);
    setError("");
    setNotice("");
    try {
      const response = await fetch(request.url(model.service), {
        method: request.method,
      });
      const cancelled =
        next === "download" &&
        response.status === 409 &&
        (
          await response
            .clone()
            .json()
            .catch(() => null)
        )?.code === "download_cancelled";
      if (!cancelled) {
        await checkResponse(response);
        setNotice(request.complete);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "操作に失敗しました。");
    } finally {
      await refresh();
      setAction(null);
    }
  }

  async function cancelDownload(model: ModelState) {
    setCancelling(model.service);
    setError("");
    setNotice("");
    try {
      await checkResponse(
        await fetch(`/api/models/${model.service}/download`, {
          method: "DELETE",
        }),
      );
      setNotice("ダウンロードを停止しました。取得済みの区間から再開できます。");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "ダウンロードの停止に失敗しました。",
      );
    } finally {
      await refresh();
      setCancelling(null);
    }
  }

  const disabled = offline || action !== null;
  return (
    <Stack spacing={1.5}>
      <Stack spacing={0.5}>
        <Typography variant="h1">モデル管理</Typography>
        <Typography variant="body2" color="text.secondary">
          GPU を解放しても、ダウンロード済みのモデルはディスクに残ります。
        </Typography>
      </Stack>
      {offline && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" onClick={() => void refresh()}>
              再接続
            </Button>
          }
        >
          API に接続できません。起動状態を確認してください。
        </Alert>
      )}
      {error && <Alert severity="error">{error}</Alert>}
      {notice && (
        <Alert severity="success" role="status">
          {notice}
        </Alert>
      )}
      {!models && !offline && (
        <LinearProgress aria-label="モデル情報を読み込み中" />
      )}
      <Box
        sx={{
          display: "grid",
          gap: 1.25,
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            sm: "repeat(2, minmax(0, 1fr))",
            xl: "repeat(3, minmax(0, 1fr))",
          },
        }}
      >
        {models?.map((model) => {
          const progress = model.downloaded_bytes;
          const saved = progress ?? model.partial_bytes;
          const downloadStatus =
            progress === null
              ? "取得済み"
              : saved === model.bytes
                ? "整合性を確認中"
                : "ダウンロード中";
          return (
            <Card key={model.service}>
              <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
                <Stack spacing={1}>
                  <Typography variant="h2">{model.label}</Typography>
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ overflowWrap: "anywhere" }}
                  >
                    {model.id}
                  </Typography>
                  <Typography variant="body2">
                    {model.stored
                      ? "保存済み"
                      : saved > 0
                        ? "途中まで保存済み"
                        : "未ダウンロード"}{" "}
                    · {megabytes.format(model.bytes / 1_000_000)} ·{" "}
                    {model.runtime.loaded
                      ? `GPU にロード済み（${model.runtime.device}）`
                      : "GPU 未ロード"}
                  </Typography>
                  {progress != null || saved > 0 ? (
                    <Stack spacing={0.5}>
                      <Typography role="status" variant="body2">
                        {downloadStatus} · {megabytes.format(saved / 1_000_000)}{" "}
                        / {megabytes.format(model.bytes / 1_000_000)}
                      </Typography>
                      <LinearProgress
                        aria-label="モデルの取得済み容量"
                        variant="determinate"
                        value={(saved / model.bytes) * 100}
                      />
                    </Stack>
                  ) : (
                    action === model.service && (
                      <LinearProgress aria-label="処理中" />
                    )
                  )}
                  <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
                    {progress != null ? (
                      <Button
                        variant="outlined"
                        color="error"
                        disabled={offline || cancelling === model.service}
                        onClick={() => void cancelDownload(model)}
                      >
                        {cancelling === model.service
                          ? "停止中…"
                          : "ダウンロードをキャンセル"}
                      </Button>
                    ) : !model.stored ? (
                      <Button
                        variant="contained"
                        disabled={disabled || model.runtime.busy}
                        onClick={() => void apply("download", model)}
                      >
                        {model.partial_bytes > 0
                          ? "ダウンロードを再開"
                          : "ダウンロード"}
                      </Button>
                    ) : null}
                    {progress === null &&
                      (model.stored || model.partial_bytes > 0) && (
                        <Button
                          color="error"
                          variant="outlined"
                          disabled={
                            disabled ||
                            model.runtime.busy ||
                            model.runtime.loaded
                          }
                          onClick={() => setConfirm(model)}
                        >
                          モデルを削除
                        </Button>
                      )}
                    {model.runtime.loaded ? (
                      <Button
                        variant="outlined"
                        disabled={disabled || model.runtime.busy}
                        onClick={() => void apply("stop", model)}
                      >
                        GPU を解放
                      </Button>
                    ) : (
                      <Button
                        variant="outlined"
                        disabled={
                          disabled || model.runtime.busy || !model.stored
                        }
                        onClick={() => void apply("start", model)}
                      >
                        起動
                      </Button>
                    )}
                  </Stack>
                </Stack>
              </CardContent>
            </Card>
          );
        })}
      </Box>
      <Dialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        aria-labelledby="delete-title"
      >
        <DialogTitle id="delete-title">モデルを削除しますか？</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {confirm?.label} の{confirm?.stored ? "重み" : "取得済みデータ"}
            を削除します。次回は最初からダウンロードします。
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button autoFocus onClick={() => setConfirm(null)}>
            キャンセル
          </Button>
          <Button
            color="error"
            onClick={() => confirm && void apply("delete", confirm)}
          >
            削除する
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
