import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { useState } from "react";
import type { Projection } from "./api";

const format = (value: number) => `${Math.round(value * 100)}%`;
const horizons = ["0〜0.2 秒", "0.2〜0.6 秒", "0.6〜1.2 秒", "1.2〜2 秒"];

export function ProjectionReadout({ frame }: { frame: Projection }) {
  const [details, setDetails] = useState(false);
  const rows = [
    {
      label: "今の発話",
      key: "vad",
      description: "各話者が現在発話している確率",
      values: frame.vad,
    },
    {
      label: "0〜0.6 秒先",
      key: "p_now",
      description: "直後にどちらの話者が話すかの予測",
      values: frame.p_now,
    },
    {
      label: "0.6〜2 秒先",
      key: "p_future",
      description: "少し先にどちらの話者が話すかの予測",
      values: frame.p_future,
    },
  ];
  const bins = [
    ...horizons.map((label, index) => ({
      label,
      values: [frame.p_bins[0][index], frame.p_bins[1][index]],
    })),
    { label: "0〜0.6 秒の平均 (p_bins_now)", values: frame.p_bins_now },
    { label: "0.6〜2 秒の平均 (p_bins_future)", values: frame.p_bins_future },
  ];
  return (
    <Stack spacing={1}>
      <Typography variant="body2" color="text.secondary">
        予測時点 {frame.time.toFixed(1)} 秒
      </Typography>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", sm: "repeat(3, minmax(0, 1fr))" },
          gap: 1,
        }}
      >
        {rows.map(({ label, description, key, values }) => (
          <Paper key={key} variant="outlined" sx={{ p: 1 }}>
            <Stack spacing={0.75}>
              <Typography variant="h2">{label}</Typography>
              <Typography variant="body2" color="text.secondary">
                {description} ({key})
              </Typography>
              {values.map((value, index) => {
                const channel = `話者 ${index + 1}`;
                return (
                  <Stack key={channel} spacing={0.25}>
                    <Stack
                      direction="row"
                      sx={{ justifyContent: "space-between" }}
                    >
                      <Typography variant="body2">{channel}</Typography>
                      <Typography
                        variant="body2"
                        sx={{ fontVariantNumeric: "tabular-nums" }}
                      >
                        {format(value)}
                      </Typography>
                    </Stack>
                    <LinearProgress
                      variant="determinate"
                      color={index === 0 ? "primary" : "secondary"}
                      aria-label={`${label} ${channel}`}
                      value={value * 100}
                    />
                  </Stack>
                );
              })}
            </Stack>
          </Paper>
        ))}
      </Box>
      <Typography variant="body2" color="text.secondary">
        p_now と p_future は、時間帯ごとに二人の合計が 100%
        になる相対的な予測です。 二人とも無音のときも比較値が出ます。
      </Typography>
      <Button
        size="small"
        variant="outlined"
        onClick={() => setDetails(true)}
        sx={{ alignSelf: "flex-start" }}
      >
        話者別の発話予測 (p_bins)
      </Button>
      <Dialog
        open={details}
        onClose={() => setDetails(false)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>話者別の発話予測 (p_bins)</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" color="text.secondary">
            時間帯ごとの発話確率です。話者ごとに算出するため、同時に高くなることもあります。
          </Typography>
          <Table size="small" aria-label="話者別の発話予測">
            <TableHead>
              <TableRow>
                <TableCell>現在からの時間</TableCell>
                <TableCell align="right">話者 1</TableCell>
                <TableCell align="right">話者 2</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {bins.map(({ label, values }) => (
                <TableRow key={label}>
                  <TableCell component="th" scope="row">
                    {label}
                  </TableCell>
                  <TableCell align="right">{format(values[0])}</TableCell>
                  <TableCell align="right">{format(values[1])}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetails(false)}>閉じる</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
