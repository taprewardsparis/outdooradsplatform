import { nextAdIndex, uuidv7, type LocationSample, type PlayEvent, type Settings } from "@oap/domain";
import { loadManifest, prepareAds, type PlayableAd } from "../lib/adCache";
import { Camera } from "../lib/camera";
import { LocationWatcher } from "../lib/location";
import { countPlays, getInstallationId, requestPersistentStorage, savePlay } from "../lib/store";
import { ScreenAwake } from "../lib/wakeLock";

declare const __APP_VERSION__: string;

export type Phase =
  | "idle" // home screen
  | "explain" // one-time explanation before permissions
  | "starting" // permissions + loading ads
  | "playing"
  | "rotate" // paused: portrait
  | "stopped" // stopped by user, or by hiding / locking the app
  | "error";

export interface Snapshot {
  phase: Phase;
  message: string | null;
  ad: PlayableAd | null;
  playKey: string | null;
  slotElapsedMs: number;
  orientation: "landscape" | "portrait";
  wakeLockHeld: boolean;
  camera: string;
  cameraReleased: boolean;
  freshRatio: number;
  location: LocationSample | null;
  locationWatching: boolean;
  online: boolean;
  playsSaved: number;
  adsReady: number;
  adsRejected: string[];
  lastRecord: PlayEvent | null;
}

interface CurrentPlay {
  playId: string;
  ad: PlayableAd;
  startedAt: number;
  locationStart: LocationSample | null;
}

const EXPLAINED_KEY = "oap.explained.v1";
const orientationNow = (): "landscape" | "portrait" => (window.innerWidth >= window.innerHeight ? "landscape" : "portrait");

export class PlayerEngine {
  private listeners = new Set<() => void>();
  private camera: Camera;
  private location: LocationWatcher;
  private awake = new ScreenAwake();
  private ads: PlayableAd[] = [];
  private cursor = 0;
  private lastAdId: string | null = null;
  private current: CurrentPlay | null = null;
  private slotTimer: number | null = null;
  private tickTimer: number | null = null;
  private installationId: string | null = null;
  private saving: Promise<void> = Promise.resolve();
  snap: Snapshot;

  constructor(private settings: Settings) {
    this.camera = new Camera(settings.cameraStallMs);
    this.location = new LocationWatcher(settings.locationFreshMs);
    this.snap = {
      phase: "idle", message: null, ad: null, playKey: null, slotElapsedMs: 0, orientation: orientationNow(),
      wakeLockHeld: false, camera: "off", cameraReleased: true, freshRatio: 0, location: null, locationWatching: false,
      online: navigator.onLine, playsSaved: 0, adsReady: 0, adsRejected: [], lastRecord: null,
    };
    window.addEventListener("resize", this.onOrientation);
    window.matchMedia?.("(orientation: landscape)").addEventListener?.("change", this.onOrientation);
    document.addEventListener("visibilitychange", this.onVisibility);
    window.addEventListener("pagehide", this.onHidden);
    window.addEventListener("online", this.onNet);
    window.addEventListener("offline", this.onNet);
    void countPlays().then((n) => this.set({ playsSaved: n })).catch(() => undefined);
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private set(patch: Partial<Snapshot>) {
    this.snap = { ...this.snap, ...patch };
    this.listeners.forEach((l) => l());
  }

  private refreshDiagnostics() {
    this.set({
      wakeLockHeld: this.awake.held,
      camera: this.camera.state,
      cameraReleased: this.camera.isReleased(),
      freshRatio: this.camera.freshRatioNow(),
      location: this.location.sample(),
      locationWatching: this.location.isWatching(),
      online: navigator.onLine,
      orientation: orientationNow(),
      slotElapsedMs: this.current ? Date.now() - this.current.startedAt : 0,
    });
  }

  // ---- user actions ------------------------------------------------------

  /** Start button. Shows the explanation the first time only. */
  start() {
    if (!localStorage.getItem(EXPLAINED_KEY)) {
      this.set({ phase: "explain", message: null });
      return;
    }
    void this.begin();
  }

  acceptExplanation() {
    localStorage.setItem(EXPLAINED_KEY, "1");
    void this.begin();
  }

  async stop() {
    await this.endCurrent("stop");
    this.teardown("stopped", null);
  }

  // ---- lifecycle ---------------------------------------------------------

  private async begin() {
    this.set({ phase: "starting", message: "Preparing…" });
    try {
      this.installationId ??= await getInstallationId();
      void requestPersistentStorage();
      try {
        await this.camera.start();
      } catch {
        throw new Error(
          this.camera.state === "denied"
            ? "Camera permission is needed. It counts people on this device only; nothing is recorded or sent."
            : "The front camera could not be started.",
        );
      }
      try {
        await this.location.start();
      } catch {
        throw new Error(
          this.location.state === "denied"
            ? "Location permission is needed to show ads for the area you are in."
            : "Location is not available yet. Check that location services are on.",
        );
      }
      const manifest = await loadManifest();
      const { ready, rejected } = await prepareAds(manifest);
      if (ready.length === 0) throw new Error("No ads could be loaded. Connect to the internet once to download them.");
      this.ads = ready;
      await this.awake.acquire();
      this.tickTimer = window.setInterval(() => this.refreshDiagnostics(), 250);
      this.set({ adsReady: ready.length, adsRejected: rejected, message: null });
      if (orientationNow() === "portrait") this.set({ phase: "rotate", ad: null, playKey: null });
      else this.nextSlot();
    } catch (err) {
      this.teardown("error", err instanceof Error ? err.message : String(err));
    }
  }

  private teardown(phase: Phase, message: string | null) {
    if (this.slotTimer !== null) window.clearTimeout(this.slotTimer);
    if (this.tickTimer !== null) window.clearInterval(this.tickTimer);
    this.slotTimer = this.tickTimer = null;
    this.current = null;
    this.camera.stop();
    this.location.stop();
    void this.awake.release().then(() => this.refreshDiagnostics());
    this.set({ phase, message, ad: null, playKey: null });
    this.refreshDiagnostics();
  }

  private nextSlot() {
    const i = nextAdIndex(this.ads.map((a) => a.id), this.lastAdId, this.cursor);
    const ad = this.ads[i];
    if (!ad) return this.teardown("error", "No ads available.");
    this.cursor = i + 1;
    this.lastAdId = ad.id;
    this.camera.beginPlay();
    this.current = { playId: uuidv7(), ad, startedAt: Date.now(), locationStart: this.location.sample() };
    this.set({ phase: "playing", ad, playKey: this.current.playId });
    this.slotTimer = window.setTimeout(() => void this.completeSlot(), this.settings.slotSeconds * 1000);
  }

  private async completeSlot() {
    await this.endCurrent(null);
    if (this.snap.phase === "playing") this.nextSlot();
  }

  /** End the current play and save it before anything else happens. `reason` null = completed. */
  private async endCurrent(reason: PlayEvent["incomplete_reason"]) {
    if (this.slotTimer !== null) window.clearTimeout(this.slotTimer);
    this.slotTimer = null;
    const play = this.current;
    this.current = null;
    if (!play || !this.installationId) return;
    const endedAt = Date.now();
    const cam = this.camera.endPlay();
    const event: Omit<PlayEvent, "sequence"> = {
      schema_version: 1,
      event_id: uuidv7(),
      installation_id: this.installationId,
      play_id: play.playId,
      ad_id: play.ad.id,
      ad_version: play.ad.version,
      ad_sha256: play.ad.sha256,
      started_at: new Date(play.startedAt).toISOString(),
      ended_at: new Date(endedAt).toISOString(),
      elapsed_ms: endedAt - play.startedAt,
      completed: reason === null,
      incomplete_reason: reason,
      orientation: orientationNow(),
      viewport_px: [window.innerWidth, window.innerHeight],
      foreground_valid: reason !== "hidden" && document.visibilityState === "visible",
      camera_status: cam.status,
      camera_fresh_frame_ratio: Math.round(cam.freshRatio * 1000) / 1000,
      location_start: play.locationStart,
      location_end: this.location.sample(),
      connectivity: navigator.onLine ? "online" : "offline",
      client_version: __APP_VERSION__,
      people_counted: null, peak_people: null, mean_people: null, faces_detected: null, motion_score: null,
      measurement_model_version: null, measurement_rule_version: null,
    };
    const job = this.saving.then(async () => {
      const saved = await savePlay(event);
      this.set({ playsSaved: this.snap.playsSaved + 1, lastRecord: saved });
    });
    this.saving = job.catch(() => undefined);
    try {
      await job;
    } catch {
      // Storage failure: stop rather than play without records (spec §5).
      this.teardown("error", "Plays could not be saved on this device (storage full or blocked). Playback stopped.");
    }
  }

  // ---- interruptions -----------------------------------------------------

  private onOrientation = () => {
    const o = orientationNow();
    this.set({ orientation: o });
    if (o === "portrait" && this.snap.phase === "playing") {
      void this.endCurrent("rotation");
      this.set({ phase: "rotate", ad: null, playKey: null });
    } else if (o === "landscape" && this.snap.phase === "rotate") {
      this.nextSlot();
    }
  };

  private onHidden = () => {
    if (this.snap.phase === "playing" || this.snap.phase === "rotate" || this.snap.phase === "starting") {
      void this.endCurrent("hidden");
      this.teardown("stopped", "Paused because the app was hidden or the screen locked. Tap Start to continue.");
    }
  };

  private onVisibility = () => {
    if (document.visibilityState === "hidden") this.onHidden();
  };

  private onNet = () => this.set({ online: navigator.onLine });
}
