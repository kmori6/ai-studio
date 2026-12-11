import { CssBaseline, LinearProgress, ThemeProvider } from "@mui/material";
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

const VoiceConversionPage = lazy(async () => ({
  default: (await import("../features/voice-conversion/voice-conversion-page"))
    .VoiceConversionPage,
}));

const SpeechEnhancementPage = lazy(async () => ({
  default: (
    await import("../features/speech-enhancement/speech-enhancement-page")
  ).SpeechEnhancementPage,
}));

const SpeechSeparationPage = lazy(async () => ({
  default: (
    await import("../features/speech-separation/speech-separation-page")
  ).SpeechSeparationPage,
}));

const TranslationPage = lazy(async () => ({
  default: (await import("../features/translation/translation-page"))
    .TranslationPage,
}));

const OcrPage = lazy(async () => ({
  default: (await import("../features/ocr/ocr-page")).OcrPage,
}));

const ImageGenerationPage = lazy(async () => ({
  default: (await import("../features/image-generation/image-generation-page"))
    .ImageGenerationPage,
}));

const VideoGenerationPage = lazy(async () => ({
  default: (await import("../features/video-generation/video-generation-page"))
    .VideoGenerationPage,
}));

const MusicGenerationPage = lazy(async () => ({
  default: (await import("../features/music-generation/music-generation-page"))
    .MusicGenerationPage,
}));

const DiarizationPage = lazy(async () => ({
  default: (await import("../features/diarization/diarization-page"))
    .DiarizationPage,
}));

const EmbeddingPage = lazy(async () => ({
  default: (await import("../features/embedding/embedding-page")).EmbeddingPage,
}));

const VadPage = lazy(async () => ({
  default: (await import("../features/vad/vad-page")).VadPage,
}));

const VapPage = lazy(async () => ({
  default: (await import("../features/vap/vap-page")).VapPage,
}));

const DecisionPage = lazy(async () => ({
  default: (await import("../features/decision/decision-page")).DecisionPage,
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
              path="voice-conversion"
              element={
                <Suspense
                  fallback={
                    <LinearProgress aria-label="音声変換画面を読み込み中" />
                  }
                >
                  <VoiceConversionPage />
                </Suspense>
              }
            />
            <Route
              path="translation"
              element={
                <Suspense
                  fallback={
                    <LinearProgress aria-label="翻訳画面を読み込み中" />
                  }
                >
                  <TranslationPage />
                </Suspense>
              }
            />
            <Route
              path="speech-enhancement"
              element={
                <Suspense
                  fallback={
                    <LinearProgress aria-label="音声強調画面を読み込み中" />
                  }
                >
                  <SpeechEnhancementPage />
                </Suspense>
              }
            />
            <Route
              path="speech-separation"
              element={
                <Suspense
                  fallback={
                    <LinearProgress aria-label="音声分離画面を読み込み中" />
                  }
                >
                  <SpeechSeparationPage />
                </Suspense>
              }
            />
            <Route
              path="ocr"
              element={
                <Suspense
                  fallback={
                    <LinearProgress aria-label="OCR 画面を読み込み中" />
                  }
                >
                  <OcrPage />
                </Suspense>
              }
            />
            <Route
              path="image-generation"
              element={
                <Suspense
                  fallback={
                    <LinearProgress aria-label="画像生成画面を読み込み中" />
                  }
                >
                  <ImageGenerationPage />
                </Suspense>
              }
            />
            <Route
              path="video-generation"
              element={
                <Suspense
                  fallback={
                    <LinearProgress aria-label="動画生成画面を読み込み中" />
                  }
                >
                  <VideoGenerationPage />
                </Suspense>
              }
            />
            <Route
              path="music-generation"
              element={
                <Suspense
                  fallback={
                    <LinearProgress aria-label="音楽生成画面を読み込み中" />
                  }
                >
                  <MusicGenerationPage />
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
              path="diarization"
              element={
                <Suspense
                  fallback={
                    <LinearProgress aria-label="話者ダイアライゼーションを読み込み中" />
                  }
                >
                  <DiarizationPage />
                </Suspense>
              }
            />
            <Route
              path="decision"
              element={
                <Suspense
                  fallback={
                    <LinearProgress aria-label="Decision 画面を読み込み中" />
                  }
                >
                  <DecisionPage />
                </Suspense>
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
            <Route
              path="embedding"
              element={
                <Suspense
                  fallback={
                    <LinearProgress aria-label="埋め込みを読み込み中" />
                  }
                >
                  <EmbeddingPage />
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
