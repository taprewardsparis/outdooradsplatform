import type { LocationSample } from "@oap/domain";

/**
 * Watches position while playing. Every play takes a sample at start and end (decision #7):
 * a fix younger than `freshMs` is "fresh"; otherwise the last known fix is used with its age.
 * Billability (#8) is decided by the server, not here.
 */
export type LocationState = "off" | "waiting" | "ok" | "denied" | "unavailable";

export class LocationWatcher {
  private watchId: number | null = null;
  private last: GeolocationPosition | null = null;
  state: LocationState = "off";

  constructor(private freshMs: number) {}

  /** Resolves once the first fix arrives (or rejects on denial / timeout). */
  start(timeoutMs = 20000): Promise<void> {
    if (!("geolocation" in navigator)) {
      this.state = "unavailable";
      return Promise.reject(new Error("geolocation unsupported"));
    }
    this.state = "waiting";
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          this.state = "unavailable";
          reject(new Error("location timeout"));
        }
      }, timeoutMs);
      this.watchId = navigator.geolocation.watchPosition(
        (pos) => {
          this.last = pos;
          this.state = "ok";
          if (!settled) {
            settled = true;
            window.clearTimeout(timer);
            resolve();
          }
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) this.state = "denied";
          if (!settled) {
            settled = true;
            window.clearTimeout(timer);
            reject(err);
          }
        },
        { enableHighAccuracy: true, maximumAge: 0 },
      );
    });
  }

  sample(): LocationSample | null {
    if (!this.last) return null;
    const age = Math.max(0, Math.round(Date.now() - this.last.timestamp));
    return {
      lat: this.last.coords.latitude,
      lon: this.last.coords.longitude,
      accuracy_m: this.last.coords.accuracy,
      sampled_at: new Date(this.last.timestamp).toISOString(),
      age_ms: age,
      source: age <= this.freshMs ? "fresh" : "last_known",
    };
  }

  isWatching(): boolean {
    return this.watchId !== null;
  }

  stop() {
    if (this.watchId !== null) navigator.geolocation.clearWatch(this.watchId);
    this.watchId = null;
    if (this.state !== "denied") this.state = "off";
  }
}
