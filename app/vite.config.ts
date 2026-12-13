import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  // Relative base keeps the same build working on Firebase Hosting,
  // Capacitor (capacitor://localhost) and Tauri (tauri://localhost).
  base: "./",
  build: {
    target: "es2022",
    sourcemap: true,
  },
  plugins: [
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "Game Platform",
        short_name: "Games",
        description: "Browser game hub: solo, hotseat and private online rooms.",
        theme_color: "#0b1120",
        background_color: "#0b1120",
        display: "standalone",
        orientation: "any",
        start_url: "./",
        scope: "./",
        icons: [
          { src: "pwa-192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512.png", sizes: "512x512", type: "image/png" },
          { src: "pwa-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Precache the shell only; the 199 game chunks are cached on demand.
        globPatterns: ["**/*.{html,css,svg,png,webmanifest}", "assets/index-*.js", "assets/workbox-window*.js"],
        globIgnores: ["assets/icons.png"],
        navigateFallback: "index.html",
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        runtimeCaching: [
          {
            urlPattern: /\/assets\/.*\.(?:js|css|png|json)$/,
            handler: "CacheFirst",
            options: {
              cacheName: "app-assets",
              expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
      },
    }),
  ],
});
