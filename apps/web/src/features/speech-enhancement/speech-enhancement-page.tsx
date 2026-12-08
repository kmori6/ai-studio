import { Box, Stack, Tab, Tabs, Typography } from "@mui/material";
import { useState } from "react";
import { LiveEnhancement } from "./live-enhancement";
import { OfflineEnhancement } from "./offline-enhancement";

export function SpeechEnhancementPage() {
  const [mode, setMode] = useState<"offline" | "streaming">("offline");

  return (
    <Stack spacing={1.5}>
      <Typography variant="h1">音声強調</Typography>
      <Tabs
        aria-label="音声強調のモード"
        value={mode}
        onChange={(_, value: typeof mode) => setMode(value)}
      >
        <Tab
          id="se-offline"
          aria-controls="se-offline-panel"
          value="offline"
          label="オフライン"
        />
        <Tab
          id="se-streaming"
          aria-controls="se-streaming-panel"
          value="streaming"
          label="ストリーミング"
        />
      </Tabs>
      <Box
        role="tabpanel"
        id={`se-${mode}-panel`}
        aria-labelledby={`se-${mode}`}
      >
        {mode === "offline" ? <OfflineEnhancement /> : <LiveEnhancement />}
      </Box>
    </Stack>
  );
}
