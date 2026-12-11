use super::{Artifact, Model};

pub static ACE_STEP: Model = Model {
    id: "ACE-Music/acestep-v15-xl-turbo-diffusers",
    label: "ACE-Step 1.5 XL Turbo",
    source: "https://huggingface.co/ACE-Music/acestep-v15-xl-turbo-diffusers/resolve/200ba991ae448051e14b0183157e35c2d27c9fb0/",
    bundle: Some("ace-step-v15-xl-turbo"),
    artifact_urls: &[],
    artifacts: &[
        Artifact {
            filename: "condition_encoder/config.json",
            bytes: 502,
            sha256: "76e9eeba7b3248500cd0f5fb7ecd66129af0c9ea98ffb762bd8879753595233b",
        },
        Artifact {
            filename: "condition_encoder/diffusion_pytorch_model.safetensors",
            bytes: 1_218_676_312,
            sha256: "ca111ca95858c8d3c3678c986dda03df20778c0de009f57109c1052866d522b2",
        },
        Artifact {
            filename: "model_index.json",
            bytes: 491,
            sha256: "26f44f97c4908851f19dbff6c25c6dfcbe17b9c74c152cc0535c47b82b80a250",
        },
        Artifact {
            filename: "scheduler/scheduler_config.json",
            bytes: 484,
            sha256: "173036e3885cdd41b7af2d2918d4bfb316d789b2ebc17f4534b2d3d2aa824fa2",
        },
        Artifact {
            filename: "text_encoder/config.json",
            bytes: 1_354,
            sha256: "c55e1b1f5e665d7c65661a6c278cbdd31c48a31565fa4218c06cd56078224ddc",
        },
        Artifact {
            filename: "text_encoder/model.safetensors",
            bytes: 1_191_586_416,
            sha256: "0437e45c94563b09e13cb7a64478fc406947a93cb34a7e05870fc8dcd48e23fd",
        },
        Artifact {
            filename: "tokenizer/added_tokens.json",
            bytes: 707,
            sha256: "c0284b582e14987fbd3d5a2cb2bd139084371ed9acbae488829a1c900833c680",
        },
        Artifact {
            filename: "tokenizer/chat_template.jinja",
            bytes: 4_116,
            sha256: "87a2728cb8dc9fe424d624542f6060ec05a1d285ebbec578bb078900e33396b5",
        },
        Artifact {
            filename: "tokenizer/merges.txt",
            bytes: 1_671_853,
            sha256: "8831e4f1a044471340f7c0a83d7bd71306a5b867e95fd870f74d0c5308a904d5",
        },
        Artifact {
            filename: "tokenizer/special_tokens_map.json",
            bytes: 613,
            sha256: "76862e765266b85aa9459767e33cbaf13970f327a0e88d1c65846c2ddd3a1ecd",
        },
        Artifact {
            filename: "tokenizer/tokenizer.json",
            bytes: 11_423_705,
            sha256: "def76fb086971c7867b829c23a26261e38d9d74e02139253b38aeb9df8b4b50a",
        },
        Artifact {
            filename: "tokenizer/tokenizer_config.json",
            bytes: 5_404,
            sha256: "443bfa629eb16387a12edbf92a76f6a6f10b2af3b53d87ba1550adfcf45f7fa0",
        },
        Artifact {
            filename: "tokenizer/vocab.json",
            bytes: 2_776_833,
            sha256: "ca10d7e9fb3ed18575dd1e277a2579c16d108e32f27439684afa0e10b1440910",
        },
        Artifact {
            filename: "transformer/config.json",
            bytes: 1_303,
            sha256: "6b6753b2833681bb0ad3363be71cafaa2b0a751146bbeb4e8ae485a407fa5775",
        },
        Artifact {
            filename: "transformer/diffusion_pytorch_model-00001-of-00002.safetensors",
            bytes: 4_986_971_904,
            sha256: "814723a63ba0b11dc4a7e8a5d43b8107c947fcdb5ab1e30c65469252272b35d7",
        },
        Artifact {
            filename: "transformer/diffusion_pytorch_model-00002-of-00002.safetensors",
            bytes: 3_350_889_672,
            sha256: "38ab6a8443be10b3c4bb0b784a5b78d471358d1b4982c139cb7893c455670b67",
        },
        Artifact {
            filename: "transformer/diffusion_pytorch_model.safetensors.index.json",
            bytes: 58_395,
            sha256: "51489f1d0c00a262324fd2aa3fd2dab559cd84493da312c89677bced3bd82b0c",
        },
        Artifact {
            filename: "vae/config.json",
            bytes: 438,
            sha256: "164a21874900efa4813175f812a7816408551b8c5ac38f2deb65347acb2fc3eb",
        },
        Artifact {
            filename: "vae/diffusion_pytorch_model.safetensors",
            bytes: 337_431_388,
            sha256: "da17edb604c40deaf09e9b24974e590d1ca83a374070e5d0884cfa4bed9a99b0",
        },
    ],
};
