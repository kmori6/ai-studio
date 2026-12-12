mod ace_step;
mod wan;

pub use ace_step::ACE_STEP;
pub use wan::WAN_VIDEO;

#[derive(Clone, Copy, Debug, Eq, Hash, PartialEq)]
pub enum Service {
    Asr,
    Tts,
    VoiceConversion,
    Translation,
    TextTranslation,
    Decision,
    FullDuplex,
    Llm,
    Ocr,
    ImageGeneration,
    VideoGeneration,
    MusicGeneration,
    Diarization,
    Embedding,
    SpeechEnhancement,
    SpeechSeparation,
}

impl Service {
    pub const ALL: [Self; 16] = [
        Self::Asr,
        Self::Tts,
        Self::VoiceConversion,
        Self::Translation,
        Self::TextTranslation,
        Self::Decision,
        Self::FullDuplex,
        Self::Llm,
        Self::Ocr,
        Self::ImageGeneration,
        Self::VideoGeneration,
        Self::MusicGeneration,
        Self::Diarization,
        Self::Embedding,
        Self::SpeechEnhancement,
        Self::SpeechSeparation,
    ];

    pub fn slug(self) -> &'static str {
        match self {
            Self::Asr => "asr",
            Self::Tts => "tts",
            Self::VoiceConversion => "voice-conversion",
            Self::Translation => "translation",
            Self::TextTranslation => "text-translation",
            Self::Decision => "decision",
            Self::FullDuplex => "full-duplex",
            Self::Llm => "llm",
            Self::Ocr => "ocr",
            Self::ImageGeneration => "image-generation",
            Self::VideoGeneration => "video-generation",
            Self::MusicGeneration => "music-generation",
            Self::Diarization => "diarization",
            Self::Embedding => "embedding",
            Self::SpeechEnhancement => "speech-enhancement",
            Self::SpeechSeparation => "speech-separation",
        }
    }

    pub fn from_slug(slug: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|service| service.slug() == slug)
    }
}

pub struct Artifact {
    pub filename: &'static str,
    pub bytes: u64,
    pub sha256: &'static str,
}

pub struct Model {
    pub id: &'static str,
    pub label: &'static str,
    pub source: &'static str,
    pub bundle: Option<&'static str>,
    pub artifact_urls: &'static [(&'static str, &'static str)],
    pub artifacts: &'static [Artifact],
}

impl Model {
    pub fn url(&self, artifact: &Artifact) -> String {
        self.artifact_urls
            .iter()
            .find(|(filename, _)| *filename == artifact.filename)
            .map_or_else(
                || format!("{}{}", self.source, artifact.filename),
                |(_, url)| (*url).to_owned(),
            )
    }

    pub fn bytes(&self) -> u64 {
        self.artifacts.iter().map(|artifact| artifact.bytes).sum()
    }
}

pub static MEANVC2: Model = Model {
    id: "ASLP-lab/MeanVC2",
    label: "MeanVC2",
    source: "https://huggingface.co/ASLP-lab/MeanVC2/resolve/39cdd19522fe896c227da691314d9a0e3b995486/",
    bundle: Some("meanvc2"),
    artifact_urls: &[
        (
            "wavlm_large_finetune.pth",
            "https://huggingface.co/bezzam/wavlm_large_finetune_seed_tts_eval/resolve/f127f699a44abb1c6e05f03522bd1b8c48be3184/wavlm_large_finetune.pth",
        ),
        (
            "wavlm_large_cfg.pt",
            "https://huggingface.co/theoracleguy/MeanVC2-OpenVox-Quality/resolve/065817b9d0eef406fbddd7915d16a62740bc014f/preprocess/ckpts/wavlm_large_cfg.pt",
        ),
    ],
    artifacts: &[
        Artifact {
            filename: "fastu2pp_80ms.pt",
            sha256: "4338739bd13e0f7718276373e9547ce1f9aa02ec0867452860df9e837f90e4d2",
            bytes: 246_292_087,
        },
        Artifact {
            filename: "fastu2pp_160ms.pt",
            sha256: "9a372c1b7178f564a15da1cd36901d7d0c9081a2fabf53cb6cc0d971deca4928",
            bytes: 246_275_643,
        },
        Artifact {
            filename: "meanvc2_40ms_40ms.safetensors",
            sha256: "01caafec9a3991a5514df9412952d24ae3370406358a01e20e03df41f2f5d515",
            bytes: 70_839_448,
        },
        Artifact {
            filename: "meanvc2_120ms_40ms.safetensors",
            sha256: "04ea21a4fb55400469e6004ae842c3e7f059f759e92946fb95123418cad5d818",
            bytes: 70_839_448,
        },
        Artifact {
            filename: "vocos.pt",
            sha256: "df1f2ba9f7ac35c96832579421ee1ed913a68c3a1d2f8a6536739f902f194a93",
            bytes: 33_223_674,
        },
        Artifact {
            filename: "wavlm_large_finetune.pth",
            sha256: "51f07e3b94d9e0262a6a675ef5a087be3dd09e8c62e9d886827f44f82fe7f94b",
            bytes: 1_301_926_579,
        },
        Artifact {
            filename: "wavlm_large_cfg.pt",
            sha256: "d8c312a42f3a73e969894b59ae918312811d5e6f34744c0e970455af6fefcd38",
            bytes: 2_333,
        },
    ],
};

pub static NEMOTRON: Model = Model {
    id: "nvidia/nemotron-3.5-asr-streaming-0.6b",
    label: "Nemotron 3.5 ASR · 0.6B",
    source: "https://huggingface.co/nvidia/nemotron-3.5-asr-streaming-0.6b/resolve/ea30d66debe3740a08b573244286791d423d6b3e/",
    bundle: None,
    artifact_urls: &[],
    artifacts: &[Artifact {
        filename: "nemotron-3.5-asr-streaming-0.6b.q8_0.gguf",
        sha256: "3fc991d3badad7277c11030a7519832cddaf2057aafed6d4b25147e953a070b1",
        bytes: 742_090_464,
    }],
};

pub static NEMOTRON_DIARIZATION: Model = Model {
    id: "nvidia/Nemotron-3-Diarization",
    label: "Nemotron 3 Diarization",
    source: "https://huggingface.co/nvidia/Nemotron-3-Diarization/resolve/52a432672732425e4c19765b9fec9b5810e6f4ba/",
    bundle: Some("nemotron-3-diarization"),
    artifact_urls: &[],
    artifacts: &[
        Artifact {
            filename: "config.json",
            bytes: 1_458,
            sha256: "dd795ec07ffa09acf18d231aa3fa8642aa5c521760953754e02559a7413b6873",
        },
        Artifact {
            filename: "processor_config.json",
            bytes: 623,
            sha256: "91726746788a024a2f0f2f699a6c3667f0d74e6a0e9288fc44fe3018e23af68e",
        },
        Artifact {
            filename: "model.safetensors",
            bytes: 396_954_592,
            sha256: "c074d86335b3b794f8fa5edc25594558f128bdb3914d27806a3a5a2e44963cb6",
        },
    ],
};

pub static EMBEDDING_GEMMA: Model = Model {
    id: "google/embeddinggemma-2",
    label: "EmbeddingGemma 2",
    source: "https://huggingface.co/google/embeddinggemma-2/resolve/f9972ac22e696a105c482202646979e33e4b5a1e/",
    bundle: Some("embeddinggemma-2"),
    artifact_urls: &[],
    artifacts: &[
        Artifact {
            filename: "config.json",
            bytes: 4_455,
            sha256: "b8f1e9931b57fbc054acdb445c41765d55b0074c58d145fa82839941ad1b5bb3",
        },
        Artifact {
            filename: "processor_config.json",
            bytes: 1_788,
            sha256: "168f6a08522f3ce5dea596d94d003af2fd691742d4f41fe1f9d8cce76bfbf69c",
        },
        Artifact {
            filename: "preprocessor_config.json",
            bytes: 511,
            sha256: "ea2ae257e901064abdd98dceb19f2b0da06af600bed15e0f99f5c85c37ee9d78",
        },
        Artifact {
            filename: "tokenizer_config.json",
            bytes: 1_599,
            sha256: "17bd5d6e9364ca49a534e1502076593317c298d4a663623091ed45388f004874",
        },
        Artifact {
            filename: "tokenizer.json",
            bytes: 32_170_510,
            sha256: "4d777ef5bdc1aa36227abdfb77c3e49e7b9c892d16e1b6bda41c393504828be4",
        },
        Artifact {
            filename: "tokenizer.model",
            bytes: 4_689_013,
            sha256: "e594c8a90eb08d8bda498ff4747977dc827ae0c3c56b5c0d41a605a22d02ef03",
        },
        Artifact {
            filename: "model.safetensors",
            bytes: 1_488_915_288,
            sha256: "197a32965d4b1105faf060417baa899e193fb73cd401f42ec9295234d5553d79",
        },
    ],
};

pub static SPEECH_ENHANCEMENT: Model = Model {
    id: "nvidia/NVIDIA-NemotronLabs-RE-USE",
    label: "NemotronLabs RE-USE",
    source: "https://huggingface.co/sakasegawa/NVIDIA-NemotronLabs-RE-USE-GGUF/resolve/117011d06bba5522006f5fcfeadfdb714b58b236/",
    bundle: None,
    artifact_urls: &[],
    artifacts: &[Artifact {
        filename: "NVIDIA-NemotronLabs-RE-USE-10M-F32.gguf",
        bytes: 38_519_136,
        sha256: "827faf209c6988b9cfd07b08ee7f212a7b2eeb7870a25380df671d55338b3879",
    }],
};

pub static SPEECH_SEPARATION: Model = Model {
    id: "alibabasglab/MossFormer2_SS_16K",
    label: "MossFormer2_SS_16K",
    source: "https://modelscope.cn/models/alibabasglab/MossFormer2_SS_16K/resolve/8fc87842bf76256bfee24773bee8b67ce5763745/",
    bundle: Some("mossformer2-ss-16k"),
    artifact_urls: &[],
    artifacts: &[Artifact {
        filename: "last_best_checkpoint.pt",
        bytes: 670_353_271,
        sha256: "00a3a48bda492db1e829b85dd443f8f43a43039a3e90f1a24962ea9caf14a11a",
    }],
};

pub static SPEECH_TRANSLATION: Model = Model {
    id: "openai/whisper-large-v3",
    label: "Whisper large-v3",
    source: "https://huggingface.co/openai/whisper-large-v3/resolve/06f233fe06e710322aca913c1bc4249a0d71fce1/",
    bundle: Some("whisper-large-v3"),
    artifact_urls: &[],
    artifacts: &[
        Artifact {
            filename: "config.json",
            bytes: 1_272,
            sha256: "ad0e8d1e46f4d01f7861a21509e5d0f977d6cc1f367a370603c92541d819807b",
        },
        Artifact {
            filename: "generation_config.json",
            bytes: 3_903,
            sha256: "fbdfa70135de9b1d31553393f14e80aaeb1936ea36576b2ba864055943c09d23",
        },
        Artifact {
            filename: "preprocessor_config.json",
            bytes: 340,
            sha256: "7ccc62c6f2765af1f3b46c00c9b5894426835a05021c8b9c01eecb6dfb542711",
        },
        Artifact {
            filename: "model.safetensors",
            bytes: 3_087_130_976,
            sha256: "a8e94b85976e5864ba3e9525c7e6c83b2a1eca42d4b797a0c7c24d778e40fd95",
        },
        Artifact {
            filename: "tokenizer.json",
            bytes: 2_480_617,
            sha256: "6d8cbd7cd0d8d5815e478dac67b85a26bbe77c1f5e0c6d76d1ce2abc0e5f21ca",
        },
        Artifact {
            filename: "tokenizer_config.json",
            bytes: 282_843,
            sha256: "844b642c73a91359722f47b35705f7174686df33d252695d8572cf9ac03a6389",
        },
        Artifact {
            filename: "added_tokens.json",
            bytes: 34_648,
            sha256: "3c51f66c4c21f9e126970078f11ae77a78c74aee8df606ee9daba86e467108e0",
        },
        Artifact {
            filename: "merges.txt",
            bytes: 493_869,
            sha256: "2df2990a395e35e8dfbc7511e08c12d56018d8d04691e0133e5d63b21e154dc6",
        },
        Artifact {
            filename: "vocab.json",
            bytes: 1_036_558,
            sha256: "e2aa043ef015641d363d8288e7c241c85e36a5c761fb303598e0710233344387",
        },
        Artifact {
            filename: "normalizer.json",
            bytes: 52_666,
            sha256: "bf1c507dc8724ca9cf9903640dacfb69dae2f00edee4f21ceba106a7392f26dd",
        },
        Artifact {
            filename: "special_tokens_map.json",
            bytes: 2_072,
            sha256: "1c70773c078cb2ca96e0fcff113102f1d3e2b1504272c3bb63b035d4a6700d87",
        },
    ],
};

pub static TEXT_TRANSLATION: Model = Model {
    id: "tencent/Hy-MT3-1.8B",
    label: "Hy-MT3-1.8B",
    source: "https://huggingface.co/tencent/Hy-MT3-1.8B/resolve/3e6f986e50bc409f31168973183bf653b236174d/",
    bundle: Some("hy-mt3-1.8b"),
    artifact_urls: &[],
    artifacts: &[
        Artifact {
            filename: "model.safetensors",
            bytes: 3_582_202_056,
            sha256: "60f9eeed302c887606f4fee9e96a3113b751123a5132651fdcfd39f2a82bf9f6",
        },
        Artifact {
            filename: "LICENSE.txt",
            bytes: 9_673,
            sha256: "974b62424d5627567283a4808181293e3ea53894cea7e75341d8e9f5f1b874cc",
        },
        Artifact {
            filename: "chat_template.jinja",
            bytes: 654,
            sha256: "b7491ec0e9c869dfce20f2176758099bf248d979dd05530ede99deb21698acee",
        },
        Artifact {
            filename: "config.json",
            bytes: 1_348,
            sha256: "478ada4b2ad7673c55fb76c1fa2501a2751bf55d545c32807275e3198428f0f6",
        },
        Artifact {
            filename: "generation_config.json",
            bytes: 221,
            sha256: "726f6353ca88628275c13ecab6e7f337c8573a9aa70776eae0bbd3eed6888035",
        },
        Artifact {
            filename: "special_tokens_map.json",
            bytes: 488,
            sha256: "bb9f59990034dae326581b9c62471523975417869f78a244b7ae2ce8cbb085eb",
        },
        Artifact {
            filename: "tokenizer.json",
            bytes: 9_527_287,
            sha256: "b475bbef1b0b2fd57dcb865332b546475bd1ede2deb3bb91bafd0c047a8a530a",
        },
        Artifact {
            filename: "tokenizer_config.json",
            bytes: 165_815,
            sha256: "53bd8581b601a8ee9caefeb988207de50b3fc0b733295bdf5ad68dec4cc0b07c",
        },
    ],
};

pub static MING_IMAGE: Model = Model {
    id: "inclusionAI/Ming-Image-0.2-Design",
    label: "Ming-Image-0.2-Design · INT8 / W4A8",
    source: "https://modelscope.cn/models/Comfy-Org/Ming-Image/resolve/cc2396e62ced59382c13b18d5bfbba20450cd820/",
    bundle: Some("ming-image-0.2-design"),
    artifact_urls: &[],
    artifacts: &[
        Artifact {
            filename: "diffusion_models/ming_image_0.2_design_int8_convrot.safetensors",
            bytes: 6_175_239_953,
            sha256: "40732a86d99e47df8decc99acdee45ee42fd5d7ea6d3c70d5b6d40ec999a55a1",
        },
        Artifact {
            filename: "text_encoders/ming_image_0.2_ling_mini_2.0_w4a8.safetensors",
            bytes: 12_813_574_339,
            sha256: "568f398909e5333877f8eae6167f97550541b6b568cf130da7b6900083c20cb0",
        },
        Artifact {
            filename: "vae/ming_image_vae_bf16.safetensors",
            bytes: 253_816_696,
            sha256: "7f5bed402dc8c77dc2e0ab1929a85d4df433b7cf7b599dfa8c353da98db0b90a",
        },
    ],
};

pub static PADDLE_OCR: Model = Model {
    id: "PaddlePaddle/PaddleOCR-VL-1.8",
    label: "PaddleOCR-VL-1.8",
    source: "",
    bundle: Some("paddleocr-vl-1.8"),
    artifact_urls: &[
        (
            "recognition/model.safetensors",
            "https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.8/resolve/ca6cbfe01cd8f7a226fdc4d0fcfed35f81695e0f/model.safetensors",
        ),
        (
            "recognition/added_tokens.json",
            "https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.8/resolve/ca6cbfe01cd8f7a226fdc4d0fcfed35f81695e0f/added_tokens.json",
        ),
        (
            "recognition/chat_template.jinja",
            "https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.8/resolve/ca6cbfe01cd8f7a226fdc4d0fcfed35f81695e0f/chat_template.jinja",
        ),
        (
            "recognition/config.json",
            "https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.8/resolve/ca6cbfe01cd8f7a226fdc4d0fcfed35f81695e0f/config.json",
        ),
        (
            "recognition/generation_config.json",
            "https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.8/resolve/ca6cbfe01cd8f7a226fdc4d0fcfed35f81695e0f/generation_config.json",
        ),
        (
            "recognition/inference.yml",
            "https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.8/resolve/ca6cbfe01cd8f7a226fdc4d0fcfed35f81695e0f/inference.yml",
        ),
        (
            "recognition/preprocessor_config.json",
            "https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.8/resolve/ca6cbfe01cd8f7a226fdc4d0fcfed35f81695e0f/preprocessor_config.json",
        ),
        (
            "recognition/processor_config.json",
            "https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.8/resolve/ca6cbfe01cd8f7a226fdc4d0fcfed35f81695e0f/processor_config.json",
        ),
        (
            "recognition/special_tokens_map.json",
            "https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.8/resolve/ca6cbfe01cd8f7a226fdc4d0fcfed35f81695e0f/special_tokens_map.json",
        ),
        (
            "recognition/tokenizer.json",
            "https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.8/resolve/ca6cbfe01cd8f7a226fdc4d0fcfed35f81695e0f/tokenizer.json",
        ),
        (
            "recognition/tokenizer.model",
            "https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.8/resolve/ca6cbfe01cd8f7a226fdc4d0fcfed35f81695e0f/tokenizer.model",
        ),
        (
            "recognition/tokenizer_config.json",
            "https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.8/resolve/ca6cbfe01cd8f7a226fdc4d0fcfed35f81695e0f/tokenizer_config.json",
        ),
        (
            "layout/config.json",
            "https://huggingface.co/PaddlePaddle/PP-DocLayoutV4_safetensors/resolve/129c3f7aa406953441d56d443ac6883733d69f24/config.json",
        ),
        (
            "layout/model.safetensors",
            "https://huggingface.co/PaddlePaddle/PP-DocLayoutV4_safetensors/resolve/129c3f7aa406953441d56d443ac6883733d69f24/model.safetensors",
        ),
        (
            "layout/inference.yml",
            "https://huggingface.co/PaddlePaddle/PP-DocLayoutV4_safetensors/resolve/129c3f7aa406953441d56d443ac6883733d69f24/inference.yml",
        ),
        (
            "layout/preprocessor_config.json",
            "https://huggingface.co/PaddlePaddle/PP-DocLayoutV4_safetensors/resolve/129c3f7aa406953441d56d443ac6883733d69f24/preprocessor_config.json",
        ),
    ],
    artifacts: &[
        Artifact {
            filename: "recognition/model.safetensors",
            bytes: 1_917_255_968,
            sha256: "f81de9c1db9fa5efcc0e7b330ae139303293706c071bbaeea2b0e8cd21c66b61",
        },
        Artifact {
            filename: "recognition/added_tokens.json",
            bytes: 25_435,
            sha256: "d6c4f5455c5a5f4fe27fc12fcb48e1823829ace3cf43c64fd9f08199e0c91a73",
        },
        Artifact {
            filename: "recognition/chat_template.jinja",
            bytes: 1_474,
            sha256: "2f27812dab7f333e471884e0c803d807f11953d5453140dfb1aaba234f872bc8",
        },
        Artifact {
            filename: "recognition/config.json",
            bytes: 2_059,
            sha256: "42782b69dc7472529b587092206886bee34a46dfa20f26310d66a2d9e66090d8",
        },
        Artifact {
            filename: "recognition/generation_config.json",
            bytes: 133,
            sha256: "f688e88f7f102d267e2d4b774b521f019f92ad279ad4b9cfbf7d1fd9f6abd28c",
        },
        Artifact {
            filename: "recognition/inference.yml",
            bytes: 43,
            sha256: "3e94fc4aa69fefdab01d6b7c42dc6e36826650de362354583c7d24f3d56477f8",
        },
        Artifact {
            filename: "recognition/preprocessor_config.json",
            bytes: 641,
            sha256: "111872ab1e8bb7fd040ac5087bfced7ab8f011f02139b088cba294964c3b1d0e",
        },
        Artifact {
            filename: "recognition/processor_config.json",
            bytes: 137,
            sha256: "1568858960a9760c54431dae693a6152e601ff55cdf6d2eab97a4a99958faea0",
        },
        Artifact {
            filename: "recognition/special_tokens_map.json",
            bytes: 1_152,
            sha256: "215bf3a1b155fafe3497f8790bedf280af92d29c2f0286c2f87a5c78baff8f7c",
        },
        Artifact {
            filename: "recognition/tokenizer.json",
            bytes: 11_189_060,
            sha256: "c8a215a59183d0d0781adc33bacd3ce6162716f7fd568fb30234a74d69803a7d",
        },
        Artifact {
            filename: "recognition/tokenizer.model",
            bytes: 1_614_363,
            sha256: "34ef7db83df785924fb83d7b887b6e822a031c56e15cff40aaf9b982988180df",
        },
        Artifact {
            filename: "recognition/tokenizer_config.json",
            bytes: 186_948,
            sha256: "60a639c9e6933f4b4f14fa53a57bc15eb3d14ea6909637577582c27975d37c23",
        },
        Artifact {
            filename: "layout/config.json",
            bytes: 4_811,
            sha256: "e127db48760be55219b4873cd0e01e2284f4a6539193967b50dbf81014cf0aae",
        },
        Artifact {
            filename: "layout/model.safetensors",
            bytes: 137_713_624,
            sha256: "93a2f6c7a0bdfe5c1d362d8494f042529fe62418967adeaa9126450a48cc38ee",
        },
        Artifact {
            filename: "layout/inference.yml",
            bytes: 1_482,
            sha256: "12073ce49d0f7c96fc5ad5ebda2098267913b6b4a21fe453a9085765034ee408",
        },
        Artifact {
            filename: "layout/preprocessor_config.json",
            bytes: 323,
            sha256: "48755e11ce7ce77d0a9438cc85d1f2350ec3d37d2fbacff82f38e0150d747f29",
        },
    ],
};

pub static IRODORI: Model = Model {
    id: "Aratako/Irodori-TTS-v5-Small",
    label: "Irodori-TTS-v5-Small",
    source: "https://huggingface.co/Aratako/Irodori-TTS-v5-Small/resolve/c3d7e80b0a139367c55c366b1b66106fed10ba06/",
    bundle: Some("irodori-tts-v5-small"),
    artifact_urls: &[(
        "weights.pth",
        "https://huggingface.co/Aratako/Semantic-DACVAE-Japanese-32dim/resolve/47376ee24834d7a05a48ebabfe3cde29b3c5e214/weights.pth",
    )],
    artifacts: &[
        Artifact {
            filename: "model.safetensors",
            bytes: 4_747_968_826,
            sha256: "2f586748437a555f8d319b4c9b80c17563a50542715a6565ac351022c35ba718",
        },
        Artifact {
            filename: "tokenizer/tokenizer.json",
            bytes: 6_721_090,
            sha256: "49db3a9c8fd42d33e573900414a3533867ba50119853cea8efeca9c451b2d785",
        },
        Artifact {
            filename: "tokenizer/tokenizer_config.json",
            bytes: 928,
            sha256: "f099107fde98d0c2d77a759f0f0212ae941ae2c55251be1f95147e0d0a9dc877",
        },
        Artifact {
            filename: "weights.pth",
            bytes: 429_620_065,
            sha256: "db120339c5ee7eca1912cdf29bc612b947a0808e69c3cebfb4936b45a762c1d5",
        },
    ],
};

pub static SMAUG_DECISIONS: Model = Model {
    id: "abacusai/Smaug-Decisions",
    label: "Smaug-Decisions",
    source: "https://huggingface.co/abacusai/Smaug-Decisions/resolve/659438c0ed99ef5736cd09f01efcd476d6baab30/",
    bundle: Some("smaug-decisions"),
    artifact_urls: &[],
    artifacts: &[
        Artifact {
            filename: "LICENSE",
            bytes: 11_358,
            sha256: "cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30",
        },
        Artifact {
            filename: "config.json",
            bytes: 4_728,
            sha256: "28695e69a4a811687894521b16f415c6989e755a87f951743ee667bb7fb5861e",
        },
        Artifact {
            filename: "processor_config.json",
            bytes: 1_689,
            sha256: "32bdf45d2ad4cc29a0822ddd157a182de76644f0419a6228d151495256e9813c",
        },
        Artifact {
            filename: "chat_template.jinja",
            bytes: 18_569,
            sha256: "0a2c8073c878ab1da004bee933a998606537bbb62016310352c7285c3f01c5b5",
        },
        Artifact {
            filename: "readout.json",
            bytes: 135,
            sha256: "935d3ce9fc42599ff243c01bc3b65f72450364a4c75a0161ca6f4b9864e7b7dc",
        },
        Artifact {
            filename: "smaug_decide.py",
            bytes: 7_068,
            sha256: "58926d9ac10c6683df8600faae611a198e626152519ab8727b796fa10f0a31ed",
        },
        Artifact {
            filename: "tokenizer.json",
            bytes: 32_169_626,
            sha256: "cc8d3a0ce36466ccc1278bf987df5f71db1719b9ca6b4118264f45cb627bfe0f",
        },
        Artifact {
            filename: "tokenizer_config.json",
            bytes: 3_728,
            sha256: "b8045a4576903e86903291d5cbdd4adfc8859e9ce3c98621bdbd957f73ed394b",
        },
        Artifact {
            filename: "model.safetensors",
            bytes: 17_224_656_900,
            sha256: "1a7272eca31e37083c41362c5453dcb1cea6c29d4cb2af985283e3c5931c3b6e",
        },
    ],
};

pub static HARU: Model = Model {
    id: "higurashi-ai/Haru-4B",
    label: "Haru-4B",
    source: "https://huggingface.co/higurashi-ai/Haru-4B/resolve/8d6e83bcd3701a76fc27a764965665da1df7da78/",
    bundle: Some("haru-4b"),
    artifact_urls: &[],
    artifacts: &[
        Artifact {
            filename: "config.json",
            bytes: 2_735,
            sha256: "ff29b2dab25780d33fe1ea8efc3d1364d31e7bef95b0b08514b935305ba2f427",
        },
        Artifact {
            filename: "tokenizer.json",
            bytes: 19_989_325,
            sha256: "06b9509352d2af50381ab2247e083b80d32d5c0aba91c272ca9ff729b6a0e523",
        },
        Artifact {
            filename: "model.safetensors",
            bytes: 10_540_113_510,
            sha256: "ad2c3534ef6bd88525e22e5da3ac4fb739368406bf3b1c852cbafbade647c0fa",
        },
    ],
};

pub const QWEN_MMPROJ: &str = "mmproj-F16.gguf";

pub static QWEN: Model = Model {
    id: "unsloth/Qwen4-35B-A3B-GGUF",
    label: "Qwen4-35B-A3B · UD-IQ4_XS",
    source: "https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF/resolve/85a51187d937d87d799be9a10fa30732ee31432c/UD-IQ4_XS/",
    bundle: Some("qwen4-35b-a3b"),
    artifact_urls: &[(
        QWEN_MMPROJ,
        "https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF/resolve/85a51187d937d87d799be9a10fa30732ee31432c/mmproj-F16.gguf",
    )],
    artifacts: &[
        Artifact {
            filename: "Qwen4-35B-A3B-UD-IQ4_XS-00001-of-00002.gguf",
            bytes: 20_516_282_464,
            sha256: "513d029c8c267ee07c9d6742dd9958629bb73d4046604524ce3a6734b813120c",
        },
        Artifact {
            filename: "Qwen4-35B-A3B-UD-IQ4_XS-00002-of-00002.gguf",
            bytes: 11_520_258_240,
            sha256: "419b93856e79a6f2338160d98d3b6b75042c57786af92c3010405b7b808dc4b4",
        },
        Artifact {
            filename: QWEN_MMPROJ,
            bytes: 899_283_200,
            sha256: "3805de49141d2695d7d399ec67766b9f9d9b5f7b00050c1f3e78b3793be77ac6",
        },
    ],
};
