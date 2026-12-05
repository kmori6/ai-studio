import {
  CssBaseline,
  LinearProgress,
  Link,
  Stack,
  ThemeProvider,
  Typography,
} from "@mui/material";
import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ModelsPage } from "../features/models/models-page";
import { Layout, StudioHome } from "./studio";
import { theme } from "./theme";

const AsrPage = lazy(async () => ({
  default: (await import("../features/asr/asr-page")).AsrPage,
}));

const TtsPage = lazy(async () => ({
  default: (await import("../features/tts/tts-page")).TtsPage,
}));

const VadPage = lazy(async () => ({
  default: (await import("../features/vad/vad-page")).VadPage,
}));

const VapPage = lazy(async () => ({
  default: (await import("../features/vap/vap-page")).VapPage,
}));

const DecisionStudio = lazy(async () => ({
  default: (await import("../features/decision/DecisionStudio")).DecisionStudio,
}));

const FullDuplexPage = lazy(async () => ({
  default: (await import("../features/full-duplex/conversation-page"))
    .FullDuplexPage,
}));

const LlmPage = lazy(async () => ({
  default: (await import("../features/llm/llm-page")).LlmPage,
}));

const root = document.getElementById("root");
if (!root) throw new Error("Missing app root");

createRoot(root).render(
  <StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<StudioHome />} />
            <Route
              path="asr"
              element={
                <Suspense
                  fallback={
                    <LinearProgress aria-label="音声認識画面を読み込み中" />
                  }
                >
                  <AsrPage />
                </Suspense>
              }
            />
            <Route
              path="tts"
              element={
                <Suspense
                  fallback={
                    <LinearProgress aria-label="音声合成画面を読み込み中" />
                  }
                >
                  <TtsPage />
                </Suspense>
              }
            />
            <Route
              path="vad"
              element={
                <Suspense
                  fallback={
                    <LinearProgress aria-label="VAD 画面を読み込み中" />
                  }
                >
                  <VadPage />
                </Suspense>
              }
            />
            <Route
              path="vap"
              element={
                <Suspense
                  fallback={
                    <LinearProgress aria-label="VAP 画面を読み込み中" />
                  }
                >
                  <VapPage />
                </Suspense>
              }
            />
            <Route
              path="decision"
              element={
                <Stack
                  spacing={1.5}
                  sx={{ height: { md: "100%" }, minHeight: 0 }}
                >
                  <Stack spacing={0.25} sx={{ flexShrink: 0 }}>
                    <Typography variant="h1">Decision</Typography>
                    <Link
                      href="https://huggingface.co/LiquidAI/d1-Omni-2B"
                      variant="body2"
                      target="_blank"
                      rel="noreferrer"
                      underline="hover"
                      sx={{ alignSelf: "start" }}
                    >
                      LiquidAI d1-Omni-2B
                    </Link>
                  </Stack>
                  <Suspense
                    fallback={
                      <LinearProgress aria-label="Decision 画面を読み込み中" />
                    }
                  >
                    <DecisionStudio />
                  </Suspense>
                </Stack>
              }
            />
            <Route
              path="full-duplex"
              element={
                <Suspense
                  fallback={
                    <LinearProgress aria-label="フルデュプレックス画面を読み込み中" />
                  }
                >
                  <FullDuplexPage />
                </Suspense>
              }
            />
            <Route
              path="llm"
              element={
                <Suspense
                  fallback={
                    <LinearProgress aria-label="LLM 画面を読み込み中" />
                  }
                >
                  <LlmPage />
                </Suspense>
              }
            />
            <Route path="models" element={<ModelsPage />} />
            <Route path="*" element={<StudioHome />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  </StrictMode>,
);
