import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { content } from "../desktop/content.ts";

export default defineConfig({
  clearScreen: false,
  plugins: [content(), react()],
  // light-dark() needs these. Android updates its WebView on its own, so tauri.conf.json can only ask this of iOS
  build: { cssTarget: ["chrome123", "safari17.5"], chunkSizeWarningLimit: 2000 },
  server: {
    // A phone reaches the page over the network. Tauri says at which address
    ...(process.env.TAURI_DEV_HOST && { host: process.env.TAURI_DEV_HOST }),
    fs: { allow: ["../.."] },
    watch: { ignored: ["**/src-tauri/**"] },
  },
});
