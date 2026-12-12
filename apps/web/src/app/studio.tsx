import CallSplitRoundedIcon from "@mui/icons-material/CallSplitRounded";
import ChatBubbleOutlineRoundedIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import DataArrayRoundedIcon from "@mui/icons-material/DataArrayRounded";
import DocumentScannerOutlinedIcon from "@mui/icons-material/DocumentScannerOutlined";
import GraphicEqRoundedIcon from "@mui/icons-material/GraphicEqRounded";
import HeadsetMicRoundedIcon from "@mui/icons-material/HeadsetMicRounded";
import HomeRoundedIcon from "@mui/icons-material/HomeRounded";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import MemoryRoundedIcon from "@mui/icons-material/MemoryRounded";
import MusicNoteOutlinedIcon from "@mui/icons-material/MusicNoteOutlined";
import NorthEastRoundedIcon from "@mui/icons-material/NorthEastRounded";
import PeopleOutlineRoundedIcon from "@mui/icons-material/PeopleOutlineRounded";
import RecordVoiceOverRoundedIcon from "@mui/icons-material/RecordVoiceOverRounded";
import RuleRoundedIcon from "@mui/icons-material/RuleRounded";
import SwapHorizRoundedIcon from "@mui/icons-material/SwapHorizRounded";
import TranslateRoundedIcon from "@mui/icons-material/TranslateRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import VideocamOutlinedIcon from "@mui/icons-material/VideocamOutlined";
import VolumeUpRoundedIcon from "@mui/icons-material/VolumeUpRounded";
import {
  Box,
  Button,
  Card,
  CardActionArea,
  CardContent,
  Stack,
  Typography,
} from "@mui/material";
import { useRef, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { AgentPanel } from "../features/agent/agent-panel";

export function Layout() {
  const { pathname } = useLocation();
  const [agentOpen, setAgentOpen] = useState(false);
  const agentToggle = useRef<HTMLButtonElement>(null);
  return (
    <Box
      sx={{
        minHeight: "100dvh",
        height: { md: "100dvh" },
        display: { md: "grid" },
        gridTemplateColumns: {
          md: "204px minmax(0, 1fr)",
          lg: agentOpen ? "204px minmax(0, 1fr) 400px" : "204px minmax(0, 1fr)",
        },
        gridTemplateRows: { md: "minmax(0, 1fr)" },
      }}
    >
      <Box
        component="header"
        sx={{
          bgcolor: "background.paper",
          borderRight: { md: 1 },
          borderBottom: { xs: 1, md: 0 },
          borderColor: "divider",
          p: { xs: 1.5, md: 2 },
          overflowY: { md: "auto" },
        }}
      >
        <Stack
          direction={{ xs: "row", md: "column" }}
          spacing={{ xs: 1, md: 2.5 }}
          sx={{
            alignItems: { xs: "center", md: "stretch" },
            justifyContent: "space-between",
            flexWrap: "wrap",
          }}
        >
          <Stack
            component={Link}
            to="/"
            direction="row"
            spacing={1.25}
            sx={{
              alignItems: "center",
              textDecoration: "none",
              color: "text.primary",
              width: "fit-content",
            }}
          >
            <Box
              component="img"
              src={`${import.meta.env.BASE_URL}ai-studio.svg`}
              alt=""
              width={35}
              height={35}
              sx={{ display: "block", flexShrink: 0 }}
            />
            <Typography
              sx={{
                fontWeight: 800,
                letterSpacing: "-.025em",
                whiteSpace: "nowrap",
              }}
            >
              AI Studio
            </Typography>
          </Stack>
          <Stack
            component="nav"
            aria-label="メインメニュー"
            direction={{ xs: "row", md: "column" }}
            spacing={0.5}
            sx={{ flexWrap: "wrap" }}
          >
            {[
              { href: "/", title: "ホーム", Icon: HomeRoundedIcon },
              ...features,
              { href: "/models", title: "モデル管理", Icon: MemoryRoundedIcon },
            ].map(({ href, title, Icon }) => (
              <Button
                key={href}
                component={Link}
                to={href}
                aria-current={pathname === href ? "page" : undefined}
                startIcon={<Icon />}
                sx={{
                  justifyContent: "flex-start",
                  bgcolor: pathname === href ? "primary.light" : undefined,
                  textAlign: "left",
                }}
              >
                {title}
              </Button>
            ))}
          </Stack>
        </Stack>
      </Box>
      <Box
        component="main"
        sx={{
          width: "100%",
          maxWidth: 1380,
          mx: "auto",
          px: { xs: 1.5, sm: 2, lg: 3 },
          py: { xs: 2, md: 2.5 },
          minWidth: 0,
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <Button
          ref={agentToggle}
          size="small"
          startIcon={<ChatBubbleOutlineRoundedIcon />}
          aria-controls="studio-agent"
          aria-expanded={agentOpen}
          onClick={() => setAgentOpen((value) => !value)}
          sx={{ alignSelf: "flex-end", flexShrink: 0, mb: 1 }}
        >
          {agentOpen ? "エージェントを閉じる" : "エージェントを開く"}
        </Button>
        <Box
          id="agent-page"
          sx={{ minWidth: 0, minHeight: 0, flex: 1, overflowY: { md: "auto" } }}
        >
          <Outlet />
        </Box>
      </Box>
      <AgentPanel
        open={agentOpen}
        close={() => {
          setAgentOpen(false);
          agentToggle.current?.focus({ preventScroll: true });
        }}
      />
    </Box>
  );
}

const features = [
  {
    href: "/llm",
    title: "LLM",
    model: "Qwen4-35B-A3B / GPT-6 Luna",
    description: "ローカルとクラウドで会話し、Responses API を試す。",
    Icon: ChatBubbleOutlineRoundedIcon,
  },
  {
    href: "/decision",
    title: "Decision",
    model: "Smaug-Decisions / GPT-6 Luna",
    description: "テキスト・音声・画像から、分類や値の抽出を試す。",
    Icon: RuleRoundedIcon,
  },
  {
    href: "/asr",
    title: "音声認識",
    model: "Nemotron 3.5 ASR / GPT-Transcribe",
    description: "マイクや音声ファイルで文字起こしを試す。",
    Icon: GraphicEqRoundedIcon,
  },
  {
    href: "/tts",
    title: "音声合成",
    model: "Irodori-TTS-v5-Small / Gemini TTS",
    description: "文章を読み上げ、声質や話し方を調整する。",
    Icon: VolumeUpRoundedIcon,
  },
  {
    href: "/voice-conversion",
    title: "音声変換",
    model: "MeanVC2",
    description: "入力音声を参照音声の声質に変換する。",
    Icon: RecordVoiceOverRoundedIcon,
  },
  {
    href: "/translation",
    title: "翻訳",
    model: "Whisper / GPT-Realtime-Translate / Hy-MT3",
    description: "音声やテキストを翻訳する。",
    Icon: TranslateRoundedIcon,
  },
  {
    href: "/speech-enhancement",
    title: "音声強調",
    model: "NemotronLabs RE-USE",
    description: "録音の雑音や残響を抑え、処理前後を聴き比べる。",
    Icon: TuneRoundedIcon,
  },
  {
    href: "/speech-separation",
    title: "音声分離",
    model: "MossFormer2_SS_16K",
    description: "重なった2人の声を分け、個別に聴く。",
    Icon: CallSplitRoundedIcon,
  },
  {
    href: "/full-duplex",
    title: "フルデュプレックス",
    model: "Haru-4B / GPT-Live-1.1",
    description: "AI と音声で通話し、相槌や割り込みを試す。",
    Icon: HeadsetMicRoundedIcon,
  },
  {
    href: "/ocr",
    title: "OCR",
    model: "PaddleOCR-VL-1.8",
    description: "画像や PDF から本文・表・数式を読み取る。",
    Icon: DocumentScannerOutlinedIcon,
  },
  {
    href: "/image-generation",
    title: "画像生成",
    model: "Ming-Image-0.2-Design / GPT-Image-2.6",
    description: "文章から画像を生成する。",
    Icon: ImageOutlinedIcon,
  },
  {
    href: "/video-generation",
    title: "動画生成",
    model: "Wan2.2-TI2V-5B / Gemini Omni 1.2 Flash",
    description: "文章や参照画像から動画を生成する。",
    Icon: VideocamOutlinedIcon,
  },
  {
    href: "/music-generation",
    title: "音楽生成",
    model: "ACE-Step 1.5 XL Turbo / Google Lyria 3.5",
    description: "曲の説明や歌詞から音楽を生成する。",
    Icon: MusicNoteOutlinedIcon,
  },
  {
    href: "/vad",
    title: "VAD",
    model: "Silero VAD v6.3",
    description: "波形の発話区間やマイクの発話状態を確認する。",
    Icon: RecordVoiceOverRoundedIcon,
  },
  {
    href: "/vap",
    title: "VAP",
    model: "MaAI · 日本語 MC-VAP",
    description: "二人の音声から次の発話を予測する。",
    Icon: SwapHorizRoundedIcon,
  },
  {
    href: "/diarization",
    title: "話者ダイアライゼーション",
    model: "Nemotron 3 Diarization",
    description: "誰がいつ話したか、発話の重なりとあわせて確認する。",
    Icon: PeopleOutlineRoundedIcon,
  },
  {
    href: "/embedding",
    title: "埋め込み",
    model: "EmbeddingGemma 2",
    description: "テキストやメディアをベクトルに変換し、類似検索する。",
    Icon: DataArrayRoundedIcon,
  },
];

export function StudioHome() {
  return (
    <Stack spacing={1.5}>
      <Typography variant="h1">AI Studio</Typography>
      <Box
        sx={{
          display: "grid",
          gap: 1.25,
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            sm: "repeat(2, minmax(0, 1fr))",
            lg: "repeat(3, minmax(0, 1fr))",
          },
        }}
      >
        {features.map(({ href, title, model, description, Icon }) => (
          <Card key={href}>
            <CardActionArea component={Link} to={href} sx={{ height: "100%" }}>
              <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
                <Stack
                  direction="row"
                  spacing={1}
                  sx={{ alignItems: "center" }}
                >
                  <Box
                    sx={{
                      display: "grid",
                      placeItems: "center",
                      p: 0.75,
                      borderRadius: 2,
                      color: "primary.main",
                      bgcolor: "primary.light",
                    }}
                  >
                    <Icon />
                  </Box>
                  <Box sx={{ flex: 1 }}>
                    <Typography variant="h2">{title}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {model}
                    </Typography>
                  </Box>
                  <NorthEastRoundedIcon fontSize="small" color="primary" />
                </Stack>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mt: 1 }}
                >
                  {description}
                </Typography>
              </CardContent>
            </CardActionArea>
          </Card>
        ))}
      </Box>
    </Stack>
  );
}
