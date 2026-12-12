# AI Studio のモデルと推論実装のライセンス

ローカルモデルの採用では、重みに MIT、Apache-2.0、BSD-2-Clause、BSD-3-Clause、OpenMDW-1.1 が適用されるものを優先します。候補は、目的に合う性能、比較評価の再現性、実際の利用例、対応する言語とハードウェアも確認します。量子化版や補助モデルは、実際に取得する配布元とその条件を確認します。 [OpenMDW-1.1 本文](https://openmdw.ai/license/1-1/)

AI Studio 本体のソースは Apache-2.0 です。モデル重みと同梱される第三者のコードには、それぞれ配布元の条件が適用されます。下表の「主な推論実装」は用途固有のランタイムを示します。CUDA や Debian のライブラリなど、基盤コンポーネントには各配布条件が適用されます。 [AI Studio の LICENSE](LICENSE) · [NVIDIA CUDA](https://docs.nvidia.com/cuda/eula/index.html)

## ローカル

| 機能 | 実際に使う重みとライセンス | 主な推論実装・条件 |
| --- | --- | --- |
| LLM | Qwen4-35B-A3B の Unsloth UD-IQ4_XS GGUF と画像入力用の mmproj-F16.gguf。公式版・量子化版とも Apache-2.0 | llama.cpp（MIT）。 [公式版](https://huggingface.co/Qwen/Qwen4-35B-A3B) · [固定 GGUF](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF/tree/85a51187d937d87d799be9a10fa30732ee31432c/UD-IQ4_XS) · [llama.cpp](https://github.com/ggml-org/llama.cpp/blob/master/LICENSE) |
| Decision | Smaug-Decisions（Apache-2.0） | Transformers と配布元の判定コード（Apache-2.0）。 [固定版](https://huggingface.co/abacusai/Smaug-Decisions/tree/659438c0ed99ef5736cd09f01efcd476d6baab30) · [Transformers](https://github.com/huggingface/transformers/blob/v5.25.0/LICENSE) |
| 音声認識 | Nemotron 3.5 ASR Streaming 0.6B（OpenMDW-1.1） | NeMo-Speech.cpp（Apache-2.0）。固定版の Hub メタデータは `other` で、モデルカードが OpenMDW-1.1 を指定しています。 [モデル条件](https://huggingface.co/nvidia/nemotron-3.5-asr-streaming-0.6b#licenseterms-of-use) · [NeMo-Speech.cpp](https://github.com/NVIDIA/NeMo-Speech.cpp/blob/v0.3.1/LICENSE) |
| 音声合成 | Irodori-TTS-v5-Small、Semantic-DACVAE-Japanese-32dim（ともに MIT 表記）。Semantic DACVAE のベースモデルは、モデルカードのメタデータが Apache-2.0、本文が SAM License と記載されています。 [Semantic DACVAE](https://huggingface.co/Aratako/Semantic-DACVAE-Japanese-32dim/tree/47376ee24834d7a05a48ebabfe3cde29b3c5e214) · [ベースモデル](https://huggingface.co/facebook/dacvae-watermarked#license) | Irodori-TTS（MIT）、DACVAE（Apache-2.0）。**Irodori のモデルカードには MIT のほかに、本人の明示的な同意のない声の再現や、誤認を狙った合成を禁止する条件があります。** [Irodori の条件](https://huggingface.co/Aratako/Irodori-TTS-v5-Small#license--ethical-restrictions) · [Irodori-TTS のライセンス](https://github.com/Aratako/Irodori-TTS/blob/2cb61fbec0594815809cb59ed01487b1c7157060/LICENSE) · [DACVAE の実装ライセンス](https://github.com/facebookresearch/dacvae/blob/414c20785fc3a28373073ea8ef7a1316eeeaca6e/LICENSE) |
| 音声変換 | MeanVC2（Apache-2.0）、UniSpeech 由来の WavLM-Large 話者エンコーダー（CC BY-SA 3.0）、Microsoft WavLM-Large 由来の設定（MIT）。いずれも利用時に取得します。 | MeanVC2（Apache-2.0）。**話者エンコーダーの商用利用は可能で、再配布時は出典・ライセンスの表示、改変版の配布時は同一条件での継承が必要です。** [MeanVC2](https://huggingface.co/ASLP-lab/MeanVC2) · [取得している重み](https://huggingface.co/bezzam/wavlm_large_finetune_seed_tts_eval/tree/f127f699a44abb1c6e05f03522bd1b8c48be3184) · [設定の配布元](https://huggingface.co/theoracleguy/MeanVC2-OpenVox-Quality) · [WavLM のライセンス](https://github.com/microsoft/unilm/blob/31c5b904ca1bf2afb4c234a6675c683a4e5fc7cd/LICENSE) |
| 翻訳・音声 | Whisper large-v3（Apache-2.0） | Transformers（Apache-2.0）。 [固定版](https://huggingface.co/openai/whisper-large-v3/tree/06f233fe06e710322aca913c1bc4249a0d71fce1) |
| 翻訳・テキスト | Hy-MT3-1.8B（Apache-2.0） | Transformers（Apache-2.0）。 [固定版](https://huggingface.co/tencent/Hy-MT3-1.8B/tree/3e6f986e50bc409f31168973183bf653b236174d) |
| 音声強調・オフライン | NemotronLabs RE-USE と利用中の GGUF（ともに OpenMDW-1.1） | speech.cpp（MIT）。 [公式版](https://huggingface.co/nvidia/NVIDIA-NemotronLabs-RE-USE) · [固定 GGUF](https://huggingface.co/sakasegawa/NVIDIA-NemotronLabs-RE-USE-GGUF/tree/117011d06bba5522006f5fcfeadfdb714b58b236) · [speech.cpp](https://github.com/nyosegawa/speech.cpp/blob/v0.12.0/LICENSE) |
| 音声強調・ストリーミング | GigaEdge Enhance Web SDK 付属の48 kHz標準・ハイブリッド、8 kHz軽量モデル。公式パッケージは MIT | GigaEdge Web SDK（MIT）。展開時に配布パッケージ内のライセンスを保持します。 [公式リリース](https://github.com/salute-developers/giga-edge-enhance/releases/tag/v1.0.0) · [ライセンス](https://github.com/salute-developers/giga-edge-enhance/blob/v1.0.0/LICENSE.txt) |
| 音声分離 | MossFormer2_SS_16K（Apache-2.0） | ClearerVoice-Studio（Apache-2.0）、FLASH-pytorch 由来の部分（MIT）。 [公式モデル](https://huggingface.co/alibabasglab/MossFormer2_SS_16K) · [ModelScope 配布元](https://modelscope.cn/models/alibabasglab/MossFormer2_SS_16K) · [NOTICE](apps/ss/NOTICE) |
| フルデュプレックス | Haru-4B（Apache-2.0） | Haru（Apache-2.0）。VibeVoice 由来の音声コーデックは Haru の第三者通知で MIT とされています。参照音声には使用権のある素材を使います。 [固定版](https://huggingface.co/higurashi-ai/Haru-4B/tree/8d6e83bcd3701a76fc27a764965665da1df7da78) · [Haru の第三者通知](https://github.com/higurashi-ai/Haru/blob/main/THIRD_PARTY_NOTICES.md) |
| OCR | PaddleOCR-VL-1.8、PP-DocLayoutV4（ともに Apache-2.0） | Transformers（Apache-2.0）。 [OCR 固定版](https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.8/tree/ca6cbfe01cd8f7a226fdc4d0fcfed35f81695e0f) · [レイアウト固定版](https://huggingface.co/PaddlePaddle/PP-DocLayoutV4_safetensors/tree/129c3f7aa406953441d56d443ac6883733d69f24) |
| 画像生成 | Ming-Image-0.2-Design と Comfy Org の量子化配布版（MIT 表記） | **ComfyUI と comfy-aimdo は GPL-3.0**。商用利用は可能で、配布するランタイムには GPL の条件が適用されます。Comfy Kitchen は Apache-2.0、参照のワークフローは MIT。 [公式重み](https://huggingface.co/inclusionAI/Ming-Image-0.2-Design#license) · [量子化版](https://huggingface.co/Comfy-Org/Ming-Image) · [実装のライセンス](apps/image/README.md) |
| 動画生成 | Wan2.2-TI2V-5B Diffusers 版（Apache-2.0、Wan VAE と Google umT5-XXL を含む） | Diffusers と Transformers（Apache-2.0）。MP4 のエンコードは PyAV と FFmpeg の x264 を使います。 [固定版](https://huggingface.co/Wan-AI/Wan2.2-TI2V-5B-Diffusers/tree/b8fff7315c768468a5333511427288870b2e9635) · [実装・エンコーダー](apps/video/README.md) |
| 音楽生成 | ACE-Step 1.5 XL Turbo Diffusers 版と付属 VAE（MIT）、Qwen3-Embedding-0.6B（Apache-2.0） | Diffusers と Transformers（Apache-2.0）。 [固定版](https://huggingface.co/ACE-Music/acestep-v15-xl-turbo-diffusers/tree/200ba991ae448051e14b0183157e35c2d27c9fb0) · [構成とライセンス](apps/music/README.md) |
| VAD | Silero VAD v6.3 の ONNX 版（MIT） | ONNX Runtime（MIT）。 [Silero](https://github.com/snakers4/silero-vad/blob/63d4a2a7bfce8cd9bb39ed8fa0afcb5236d73e01/LICENSE) · [ONNX Runtime](https://github.com/microsoft/onnxruntime/blob/main/LICENSE) |
| VAP | 日本語 MC-VAP（MIT）。CPC 60k は Meta の MIT 表記のある公式プロジェクトが同じファイルを配布しているため、MIT として扱います。 | MaAI（MIT）。MC-VAP に含まれる CPC の24テンソルは Meta 配布版と一致します。 [MC-VAP](https://huggingface.co/maai-kyoto/vap_mc_jp_kyoto/tree/336d0137c836c3f95b996ba7f20a6b9f27b667d5) · [CPC の配布コード](https://github.com/facebookresearch/CPC_audio/blob/main/hubconf.py#L21-L24) · [CPC のライセンス](https://github.com/facebookresearch/CPC_audio#license) · [MaAI](https://pypi.org/project/maai/0.2.28/) |
| 話者ダイアライゼーション | Nemotron-3-Diarization（OpenMDW-1.1） | Transformers（Apache-2.0）。 [固定版](https://huggingface.co/nvidia/Nemotron-3-Diarization/tree/52a432672732425e4c19765b9fec9b5810e6f4ba) |
| 埋め込み | EmbeddingGemma 2（Apache-2.0） | Transformers（Apache-2.0）。 [固定版](https://huggingface.co/google/embeddinggemma-2/tree/f9972ac22e696a105c482202646979e33e4b5a1e) |

## 共通で使うランタイム

PyTorch 本体は BSD-3-Clause です。PyTorch の CUDA 版に含まれる各ライブラリには追加の条件があります。FFmpeg はビルド構成により LGPL または GPL が適用されます。配布するコンテナについては、入っているパッケージの条件を確認します。 [PyTorch](https://github.com/pytorch/pytorch/blob/main/LICENSE) · [FFmpeg のライセンス](https://ffmpeg.org/legal.html)

## クラウド

LLM・Decision・エージェントの GPT-6 Luna、音声認識の GPT Transcribe / GPT Live Transcribe、翻訳の GPT Realtime Translate、フルデュプレックスの GPT Live 1.1、画像生成の GPT Image は OpenAI API の利用条件に従います。エージェントが呼び出す Codex CLI のソースは Apache-2.0 です。 [OpenAI Services Agreement](https://openai.com/policies/services-agreement/) · [Codex CLI](https://github.com/openai/codex/blob/main/LICENSE)

動画生成の Gemini Omni 1.2 Flash は、選んだ接続先に応じて Gemini Developer API または Google Cloud の利用条件に従います。 [Gemini API の利用条件](https://ai.google.dev/gemini-api/terms) · [Google Cloud の利用条件](https://cloud.google.com/terms) · [動画生成のセットアップ](apps/video/README.md)

音楽生成の Google Lyria 3.5 は Gemini Developer API の利用条件に従います。 [Gemini API の利用条件](https://ai.google.dev/gemini-api/terms) · [音楽生成のセットアップ](apps/music/README.md)

音声合成の Gemini 3.8 Flash-Lite TTS と Flash TTS は Gemini Developer API の利用条件に従います。 [Gemini API の利用条件](https://ai.google.dev/gemini-api/terms) · [音声合成のセットアップ](apps/tts/README.md)
