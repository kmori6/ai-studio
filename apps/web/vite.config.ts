import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "STUDIO_");
  return {
    plugins: [react()],
    build: { license: { fileName: "THIRD-PARTY-LICENSES.md" } },
    preview: { host: "127.0.0.1" },
    server: {
      host: "127.0.0.1",
      allowedHosts: env.STUDIO_TAILSCALE_ORIGIN
        ? [new URL(env.STUDIO_TAILSCALE_ORIGIN).hostname]
        : [],
      port: 5189,
      strictPort: true,
      proxy: {
        "/api": {
          target: env.STUDIO_API_URL || "http://127.0.0.1:8790",
          ws: true,
        },
      },
    },
  };
});
