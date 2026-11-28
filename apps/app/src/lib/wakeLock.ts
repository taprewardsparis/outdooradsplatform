import { Capacitor } from "@capacitor/core";
import { KeepAwake } from "@capacitor-community/keep-awake";

/** Keeps the screen on: native keep-awake on Android, Screen Wake Lock API on the web (re-requested if released). */
export class ScreenAwake {
  private sentinel: WakeLockSentinel | null = null;
  private wanted = false;
  held = false;

  async acquire(): Promise<void> {
    this.wanted = true;
    if (Capacitor.isNativePlatform()) {
      try {
        await KeepAwake.keepAwake();
        this.held = true;
      } catch {
        this.held = false;
      }
      return;
    }
    try {
      if (!("wakeLock" in navigator)) return;
      this.sentinel = await navigator.wakeLock.request("screen");
      this.held = true;
      this.sentinel.addEventListener("release", () => {
        this.held = false;
        this.sentinel = null;
        // Re-request if we still want it and the page is visible.
        if (this.wanted && document.visibilityState === "visible") void this.acquire();
      });
    } catch {
      this.held = false;
    }
  }

  async release(): Promise<void> {
    this.wanted = false;
    if (Capacitor.isNativePlatform()) {
      await KeepAwake.allowSleep().catch(() => undefined);
    } else {
      await this.sentinel?.release().catch(() => undefined);
    }
    this.sentinel = null;
    this.held = false;
  }
}
