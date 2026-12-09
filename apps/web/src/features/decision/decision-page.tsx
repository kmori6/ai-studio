import { Link, Stack, Tab, Tabs, Typography } from "@mui/material";
import { useState } from "react";
import { CloudDecision } from "./cloud-decision";
import { DecisionStudio } from "./DecisionStudio";

export function DecisionPage() {
  const [provider, setProvider] = useState<"local" | "cloud">("local");
  const local = provider === "local";
  return (
    <Stack spacing={1.25} sx={{ height: { md: "100%" }, minHeight: 0 }}>
      <Stack spacing={0.25} sx={{ flexShrink: 0 }}>
        <Typography variant="h1">Decision</Typography>
        <Link
          href={
            local
              ? "https://huggingface.co/abacusai/Smaug-Decisions"
              : "https://developers.openai.com/ja-JP/api/docs/guides/decisions"
          }
          variant="body2"
          target="_blank"
          rel="noreferrer"
          underline="hover"
          sx={{ alignSelf: "start" }}
        >
          {local
            ? "Abacus.AI Smaug-Decisions"
            : "OpenAI Decisions API · GPT-6 Luna"}
        </Link>
      </Stack>
      <Tabs
        value={provider}
        onChange={(_, next: "local" | "cloud") => setProvider(next)}
        aria-label="判定の実行先"
        sx={{ flexShrink: 0, borderBottom: 1, borderColor: "divider" }}
      >
        <Tab value="local" label="ローカル" />
        <Tab value="cloud" label="クラウド" />
      </Tabs>
      {local ? <DecisionStudio /> : <CloudDecision />}
    </Stack>
  );
}
