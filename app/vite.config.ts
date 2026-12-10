import { defineConfig } from "vite";

export default defineConfig({
  // Relative base keeps the same build working on Firebase Hosting,
  // Capacitor (capacitor://localhost) and Tauri (tauri://localhost).
  base: "./",
  build: {
    target: "es2022",
    sourcemap: true,
  },
});
