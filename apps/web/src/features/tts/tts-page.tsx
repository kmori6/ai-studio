import { Box, Stack, Tab, Tabs, Typography } from "@mui/material";
import { useState } from "react";
import { CloudTts } from "./cloud-tts";
import { LocalTts } from "./local-tts";

export function TtsPage() {
  const [provider, setProvider] = useState<"local" | "cloud">("local");
  const [localBusy, setLocalBusy] = useState(false);
  const [cloudBusy, setCloudBusy] = useState(false);
  const busy = localBusy || cloudBusy;
  return (
    <Stack spacing={1.5}>
      <Typography variant="h1">音声合成</Typography>
      <Tabs
        value={provider}
        onChange={(_, next) => setProvider(next)}
        aria-label="合成の実行先"
        sx={{ borderBottom: 1, borderColor: "divider" }}
      >
        <Tab
          label="ローカル"
          value="local"
          id="tts-local-tab"
          aria-controls="tts-local-panel"
          disabled={busy && provider !== "local"}
        />
        <Tab
          label="クラウド"
          value="cloud"
          id="tts-cloud-tab"
          aria-controls="tts-cloud-panel"
          disabled={busy && provider !== "cloud"}
        />
      </Tabs>
      <Box
        hidden={provider !== "local"}
        role="tabpanel"
        id="tts-local-panel"
        aria-labelledby="tts-local-tab"
      >
        <LocalTts onBusy={setLocalBusy} />
      </Box>
      <Box
        hidden={provider !== "cloud"}
        role="tabpanel"
        id="tts-cloud-panel"
        aria-labelledby="tts-cloud-tab"
      >
        <CloudTts onBusy={setCloudBusy} />
      </Box>
    </Stack>
  );
}
