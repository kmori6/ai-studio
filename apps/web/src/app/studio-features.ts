import type { SvgIconComponent } from "@mui/icons-material";
import CallSplitRoundedIcon from "@mui/icons-material/CallSplitRounded";
import ChatBubbleOutlineRoundedIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import DataArrayRoundedIcon from "@mui/icons-material/DataArrayRounded";
import DocumentScannerOutlinedIcon from "@mui/icons-material/DocumentScannerOutlined";
import GraphicEqRoundedIcon from "@mui/icons-material/GraphicEqRounded";
import HeadsetMicRoundedIcon from "@mui/icons-material/HeadsetMicRounded";
import HearingOutlinedIcon from "@mui/icons-material/HearingOutlined";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import MusicNoteOutlinedIcon from "@mui/icons-material/MusicNoteOutlined";
import PeopleOutlineRoundedIcon from "@mui/icons-material/PeopleOutlineRounded";
import RecordVoiceOverRoundedIcon from "@mui/icons-material/RecordVoiceOverRounded";
import RuleRoundedIcon from "@mui/icons-material/RuleRounded";
import SwapHorizRoundedIcon from "@mui/icons-material/SwapHorizRounded";
import TranslateRoundedIcon from "@mui/icons-material/TranslateRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import VideocamOutlinedIcon from "@mui/icons-material/VideocamOutlined";
import VolumeUpRoundedIcon from "@mui/icons-material/VolumeUpRounded";

export const studioCategories = [
  "汎用",
  "音声",
  "画像",
  "映像",
  "音楽",
] as const;

type StudioFeature = {
  href: string;
  category: (typeof studioCategories)[number];
  title: string;
  model: string;
  description: string;
  Icon: SvgIconComponent;
};

export const features = [
  {
    href: "/llm",
    category: "汎用",
    title: "LLM",
    model: "Qwen4-35B-A3B / GPT-6 Luna",
    description: "ローカルとクラウドで会話し、Responses API を試す。",
    Icon: ChatBubbleOutlineRoundedIcon,
  },
  {
    href: "/decision",
    category: "汎用",
    title: "Decision",
    model: "Smaug-Decisions / GPT-6 Luna",
    description: "テキスト・音声・画像から、分類や値の抽出を試す。",
    Icon: RuleRoundedIcon,
  },
  {
    href: "/asr",
    category: "音声",
    title: "音声認識",
    model: "Nemotron 3.5 ASR / GPT-Transcribe",
    description: "マイクや音声ファイルで文字起こしを試す。",
    Icon: GraphicEqRoundedIcon,
  },
  {
    href: "/tts",
    category: "音声",
    title: "音声合成",
    model: "Irodori-TTS-v5-Small / Gemini TTS",
    description: "文章を読み上げ、声質や話し方を調整する。",
    Icon: VolumeUpRoundedIcon,
  },
  {
    href: "/voice-conversion",
    category: "音声",
    title: "音声変換",
    model: "MeanVC2",
    description: "入力音声を参照音声の声質に変換する。",
    Icon: RecordVoiceOverRoundedIcon,
  },
  {
    href: "/translation",
    category: "汎用",
    title: "翻訳",
    model: "Whisper / GPT-Realtime-Translate / Hy-MT3",
    description: "音声やテキストを翻訳する。",
    Icon: TranslateRoundedIcon,
  },
  {
    href: "/speech-enhancement",
    category: "音声",
    title: "音声強調",
    model: "NemotronLabs RE-USE",
    description: "録音の雑音や残響を抑え、処理前後を聴き比べる。",
    Icon: TuneRoundedIcon,
  },
  {
    href: "/speech-separation",
    category: "音声",
    title: "音声分離",
    model: "MossFormer2_SS_16K",
    description: "重なった2人の声を分け、個別に聴く。",
    Icon: CallSplitRoundedIcon,
  },
  {
    href: "/full-duplex",
    category: "音声",
    title: "フルデュプレックス",
    model: "Haru-4B / GPT-Live-1.1",
    description: "AI と音声で通話し、相槌や割り込みを試す。",
    Icon: HeadsetMicRoundedIcon,
  },
  {
    href: "/ocr",
    category: "画像",
    title: "OCR",
    model: "PaddleOCR-VL-1.8",
    description: "画像や PDF から本文・表・数式を読み取る。",
    Icon: DocumentScannerOutlinedIcon,
  },
  {
    href: "/image-generation",
    category: "画像",
    title: "画像生成",
    model: "Ming-Image-0.2-Design / GPT-Image-2.6",
    description: "文章から画像を生成する。",
    Icon: ImageOutlinedIcon,
  },
  {
    href: "/video-generation",
    category: "映像",
    title: "動画生成",
    model: "Wan2.2-TI2V-5B / Gemini Omni 1.2 Flash",
    description: "文章や参照画像から動画を生成する。",
    Icon: VideocamOutlinedIcon,
  },
  {
    href: "/music-generation",
    category: "音楽",
    title: "音楽生成",
    model: "ACE-Step 1.5 XL Turbo / Google Lyria 3.5",
    description: "曲の説明や歌詞から音楽を生成する。",
    Icon: MusicNoteOutlinedIcon,
  },
  {
    href: "/vad",
    category: "音声",
    title: "VAD",
    model: "Silero VAD v6.3",
    description: "波形の発話区間やマイクの発話状態を確認する。",
    Icon: HearingOutlinedIcon,
  },
  {
    href: "/vap",
    category: "音声",
    title: "VAP",
    model: "MaAI · 日本語 MC-VAP",
    description: "二人の音声から次の発話を予測する。",
    Icon: SwapHorizRoundedIcon,
  },
  {
    href: "/diarization",
    category: "音声",
    title: "話者ダイアライゼーション",
    model: "Nemotron 3 Diarization",
    description: "誰がいつ話したか、発話の重なりとあわせて確認する。",
    Icon: PeopleOutlineRoundedIcon,
  },
  {
    href: "/embedding",
    category: "汎用",
    title: "埋め込み",
    model: "EmbeddingGemma 2",
    description: "テキストやメディアをベクトルに変換し、類似検索する。",
    Icon: DataArrayRoundedIcon,
  },
] satisfies StudioFeature[];
