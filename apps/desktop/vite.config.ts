import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { content } from "./content.ts";

export default defineConfig({
  clearScreen: false,
  ...(process.env.VITE_CACHE_DIR ? { cacheDir: process.env.VITE_CACHE_DIR } : {}),
  plugins: [content(), react()],
  // The WebViews of Windows, macOS 14 and Linux know light-dark()
  // Speech recognition: only the smaller of its engines, without the graphics card
  resolve: { alias: { "onnxruntime-web/webgpu": "onnxruntime-web/wasm" } },
  optimizeDeps: { exclude: ["@huggingface/transformers", "onnxruntime-web"] },
  worker: { format: "es" },
  build: { cssTarget: ["chrome123", "safari17.5"], chunkSizeWarningLimit: 2000 },
  server: { fs: { allow: ["../.."] }, watch: { ignored: ["**/src-tauri/**"] } },
});
