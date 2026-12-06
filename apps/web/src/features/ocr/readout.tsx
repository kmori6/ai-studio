import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import {
  Box,
  Button,
  ButtonBase,
  Card,
  CardContent,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableRow,
  Tabs,
  Typography,
} from "@mui/material";
import { useMemo, useState } from "react";
import { blockLabel, type OcrResult } from "./api";

function OcrTable({ text }: { text: string }) {
  const rows = useMemo(() => {
    // Keep the model's cell text and spans. The parsed elements are never attached to the page.
    const template = document.createElement("template");
    template.innerHTML = text;
    const table = template.content.querySelector("table");
    return Array.from(table?.rows ?? [], (row) => ({
      index: row.rowIndex,
      cells: Array.from(row.cells, (cell) => ({
        index: cell.cellIndex,
        text: cell.textContent,
        header: cell.tagName === "TH",
        rowSpan: cell.rowSpan,
        colSpan: cell.colSpan,
      })),
    }));
  }, [text]);

  if (!rows.length)
    return <Typography sx={{ whiteSpace: "pre-wrap" }}>{text}</Typography>;
  return (
    <TableContainer>
      <Table size="small" aria-label="読み取った表">
        <TableBody>
          {rows.map(({ index, cells }) => (
            <TableRow key={index}>
              {cells.map(
                ({ index: column, text, rowSpan, colSpan, header }) => (
                  <TableCell
                    key={column}
                    component={header ? "th" : "td"}
                    rowSpan={rowSpan}
                    colSpan={colSpan}
                  >
                    {text}
                  </TableCell>
                ),
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

export function OcrReadout({
  result,
  busy,
  selected,
  onSelect,
  view,
  onView,
}: {
  result: OcrResult | null;
  busy: boolean;
  selected: number | null;
  onSelect: (index: number) => void;
  view: "blocks" | "markdown";
  onView: (view: "blocks" | "markdown") => void;
}) {
  const [copyStatus, setCopyStatus] = useState<{
    result: OcrResult;
    message: string;
  } | null>(null);

  async function copy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.markdown);
      setCopyStatus({ result, message: "コピーしました" });
    } catch {
      setCopyStatus({ result, message: "結果を選択してコピーしてください。" });
    }
  }

  return (
    <Card sx={{ maxHeight: { md: "100%" }, overflowY: { md: "auto" } }}>
      <CardContent>
        <Stack spacing={1.25}>
          <Stack
            direction="row"
            sx={{ alignItems: "center", justifyContent: "space-between" }}
          >
            <Typography variant="h2">読み取り結果</Typography>
            <Button
              size="small"
              startIcon={<ContentCopyRoundedIcon />}
              disabled={!result?.markdown}
              onClick={() => void copy()}
            >
              Markdown をコピー
            </Button>
          </Stack>
          {result ? (
            <>
              <Tabs
                value={view}
                onChange={(_, next: "blocks" | "markdown") => onView(next)}
                aria-label="結果の表示形式"
              >
                <Tab
                  label={`読み取り順（${result.blocks.length}）`}
                  value="blocks"
                />
                <Tab label="Markdown" value="markdown" />
              </Tabs>
              <Box
                sx={{
                  maxHeight: { md: "calc(100dvh - 245px)" },
                  overflow: "auto",
                  overflowWrap: "anywhere",
                }}
              >
                {view === "markdown" ? (
                  <Box component="pre" sx={{ m: 0, whiteSpace: "pre-wrap" }}>
                    {result.markdown || "読み取れる文字がありませんでした。"}
                  </Box>
                ) : result.blocks.length ? (
                  <Stack spacing={1}>
                    {result.blocks.map(({ id, label, text }, index) => (
                      <Box
                        component="section"
                        key={id}
                        id={`ocr-block-${index}`}
                        sx={{
                          px: 1,
                          pb: 1,
                          border: 1,
                          borderColor:
                            index === selected ? "primary.main" : "divider",
                          borderRadius: 1,
                          minWidth: 0,
                        }}
                      >
                        <ButtonBase
                          onClick={() => onSelect(index)}
                          aria-pressed={index === selected}
                          sx={{
                            py: 0.75,
                            px: 0.25,
                            minHeight: 34,
                            width: "100%",
                            justifyContent: "flex-start",
                            color: "primary.main",
                          }}
                        >
                          {index + 1}. {blockLabel(label)}
                        </ButtonBase>
                        {label === "table" && text ? (
                          <OcrTable text={text} />
                        ) : (
                          <Typography
                            variant="body2"
                            sx={{ whiteSpace: "pre-wrap" }}
                          >
                            {text}
                          </Typography>
                        )}
                      </Box>
                    ))}
                  </Stack>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    読み取れる領域がありませんでした。
                  </Typography>
                )}
              </Box>
            </>
          ) : (
            <Typography variant="body2" color="text.secondary">
              {busy
                ? "読み取り結果を待っています。"
                : "画像または PDF を読み取ると、結果を確認できます。"}
            </Typography>
          )}
          {copyStatus && copyStatus.result === result && (
            <Typography role="status" variant="caption" color="text.secondary">
              {copyStatus.message}
            </Typography>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
