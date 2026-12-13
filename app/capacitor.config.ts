import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Native shells reuse the same Vite build (`webDir: dist`) thanks to the
 * relative `base` in vite.config.ts. The Android project is added with
 * `npx cap add android` once a JDK + Android SDK are available.
 */
const config: CapacitorConfig = {
  appId: "com.gamespace.app",
  appName: "Game Platform",
  webDir: "dist",
  android: {
    backgroundColor: "#0b1120",
  },
};

export default config;
