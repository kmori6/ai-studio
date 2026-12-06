import UploadFileOutlinedIcon from "@mui/icons-material/UploadFileOutlined";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  LinearProgress,
  Link,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { CameraCapture } from "../../components/camera-capture";
import { useObjectUrl } from "../../hooks/use-object-url";
import { type OcrResult, parseDocument } from "./api";
import { DocumentPreview } from "./document-preview";
import { OcrReadout } from "./readout";

const maxSize = 20 * 1024 * 1024;

export function OcrPage() {
  const [file, setFile] = useState<File | null>(null);
  const [page, setPage] = useState("1");
  const [pageCount, setPageCount] = useState<number>();
  const [result, setResult] = useState<OcrResult | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [view, setView] = useState<"blocks" | "markdown">("blocks");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const active = useRef<AbortController | null>(null);
  const pdf = Boolean(
    file && (file.type === "application/pdf" || /\.pdf$/i.test(file.name)),
  );
  const inputImage = useObjectUrl(pdf ? null : file);

  useEffect(() => () => active.current?.abort(), []);

  function selectFile(next: File | null) {
    setError("");
    if (next && (!next.size || next.size > maxSize)) {
      setError("20 MB 以下の画像または PDF を選んでください。");
      return;
    }
    setFile(next);
    setPage("1");
    setPageCount(undefined);
    setResult(null);
    setSelected(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || active.current) return;
    const number = Number(page);
    if (
      pdf &&
      (!Number.isInteger(number) ||
        number < 1 ||
        (pageCount && number > pageCount))
    ) {
      setError("PDF のページ番号を確認してください。");
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError("");
    setResult(null);
    setSelected(null);
    try {
      const parsed = await parseDocument(
        file,
        pdf ? number : 1,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setResult(parsed);
      setPageCount(parsed.pages);
      setView("blocks");
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(
          cause instanceof Error
            ? cause.message
            : "文書を読み取れませんでした。",
        );
      }
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function selectPreviewBlock(index: number) {
    setSelected(index);
    setView("blocks");
    window.requestAnimationFrame(() => {
      document
        .getElementById(`ocr-block-${index}`)
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  }

  return (
    <Stack spacing={1.5} sx={{ height: { md: "100%" }, minHeight: 0 }}>
      <Box sx={{ flexShrink: 0 }}>
        <Typography variant="h1">OCR</Typography>
        <Link
          href="https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.8"
          variant="body2"
          target="_blank"
          rel="noreferrer"
          underline="hover"
        >
          PaddleOCR-VL-1.8
        </Link>
      </Box>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            md: "repeat(2, minmax(0, 1fr))",
          },
          gap: 1.5,
          flex: 1,
          minHeight: 0,
          alignItems: "start",
        }}
      >
        <Card
          component="form"
          onSubmit={(event) => void submit(event)}
          sx={{ maxHeight: { md: "100%" }, overflowY: { md: "auto" } }}
        >
          <CardContent>
            <Stack spacing={1.25}>
              <Typography variant="h2">原本</Typography>
              <Stack
                direction="row"
                sx={{ gap: 1, flexWrap: "wrap", alignItems: "center" }}
              >
                <Button
                  variant="outlined"
                  type="button"
                  startIcon={<UploadFileOutlinedIcon />}
                  onClick={() => picker.current?.click()}
                  disabled={busy}
                >
                  ファイルを選ぶ
                </Button>
                <CameraCapture disabled={busy} onCapture={selectFile} />
                <input
                  ref={picker}
                  hidden
                  type="file"
                  aria-label="OCR の入力ファイル"
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                  onChange={(event) => {
                    selectFile(event.target.files?.[0] ?? null);
                    event.target.value = "";
                  }}
                />
                {pdf && (
                  <TextField
                    label="ページ"
                    size="small"
                    type="number"
                    value={page}
                    onChange={(event) => setPage(event.target.value)}
                    disabled={busy}
                    required
                    slotProps={{ htmlInput: { min: 1, max: pageCount } }}
                    sx={{ width: 92 }}
                  />
                )}
                <Button
                  type="submit"
                  variant="contained"
                  disabled={!file || busy}
                >
                  読み取る
                </Button>
              </Stack>
              {file && (
                <Stack
                  direction="row"
                  sx={{ justifyContent: "space-between", alignItems: "center" }}
                >
                  <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
                    {file.name}
                  </Typography>
                  <Button
                    size="small"
                    type="button"
                    sx={{ flexShrink: 0 }}
                    onClick={() => selectFile(null)}
                    disabled={busy}
                  >
                    取り外す
                  </Button>
                </Stack>
              )}
              {error && <Alert severity="error">{error}</Alert>}
              {busy && (
                <Stack spacing={0.5} role="status">
                  <Typography variant="body2">
                    ローカルモデルを準備して読み取り中
                  </Typography>
                  <LinearProgress aria-label="文書を読み取り中" />
                </Stack>
              )}
              <DocumentPreview
                result={result}
                inputImage={inputImage}
                selected={selected}
                onSelect={selectPreviewBlock}
              />
              <Typography variant="caption" color="text.secondary">
                20 MB までの PNG・JPEG・WebP・PDF。PDF
                はページ単位で読み取ります。
              </Typography>
            </Stack>
          </CardContent>
        </Card>
        <OcrReadout
          result={result}
          busy={busy}
          selected={selected}
          onSelect={setSelected}
          view={view}
          onView={setView}
        />
      </Box>
    </Stack>
  );
}
