export const gigaEdgeModels = [
  { value: "quality48", label: "48 kHz 標準" },
  { value: "hybrid48", label: "48 kHz ハイブリッド" },
  { value: "fast8", label: "8 kHz 軽量" },
] as const;

export type GigaEdgeModel = (typeof gigaEdgeModels)[number]["value"];

type GigaEdgeNode = AudioWorkletNode & { destroy(): void };

type GigaEdgeModule = {
  GigaEdgeEnhanceSDK: {
    isEnvironmentSupported(): boolean;
    create(
      context: AudioContext,
      settings: { loggerVerbosity: "silent" },
    ): {
      createAudioNode(features: {
        noiseCancellation: GigaEdgeModel;
        normalization: boolean;
      }): Promise<GigaEdgeNode | Error>;
    };
  };
};

export async function createGigaEdgeNode(
  context: AudioContext,
  model: GigaEdgeModel,
  normalization: boolean,
) {
  const path = new URL(
    `${import.meta.env.BASE_URL}gigaedge/dist/utils/sdk.bundle.js`,
    window.location.href,
  ).href;
  let module: GigaEdgeModule;
  try {
    module = await import(/* @vite-ignore */ path);
  } catch {
    throw new Error(
      "GigaEdge SDK を読み込めませんでした。apps/web で bun run setup:gigaedge を実行してください。",
    );
  }
  const { GigaEdgeEnhanceSDK } = module;
  if (!GigaEdgeEnhanceSDK.isEnvironmentSupported()) {
    throw new Error("このブラウザではストリーミング音声強調を利用できません。");
  }
  const sdk = GigaEdgeEnhanceSDK.create(context, { loggerVerbosity: "silent" });
  const node = await sdk.createAudioNode({
    noiseCancellation: model,
    normalization,
  });
  if (node instanceof Error) {
    throw new Error(
      "GigaEdge モデルを読み込めませんでした。再実行してください。",
    );
  }
  return node;
}
