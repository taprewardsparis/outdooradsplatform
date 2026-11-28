import { defineConfig } from "@playwright/test";

// Runs locally in the Claude Code session against the production build (no GitHub Actions, decision #25).
// Uses the system Chrome with a fake camera; no real camera or people are involved.
export default defineConfig({
  testDir: "tests",
  timeout: 60_000,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:4173",
    viewport: { width: 1280, height: 720 },
    permissions: ["camera", "geolocation"],
    geolocation: { latitude: 48.8566, longitude: 2.3522, accuracy: 15 },
    launchOptions: {
      executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
      args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
    },
  },
  webServer: {
    command: "pnpm build && pnpm preview",
    url: "http://localhost:4173",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
