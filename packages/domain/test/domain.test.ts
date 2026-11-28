import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, resolveSettings, nextAdIndex, PlayEventSchema, uuidv7, ManifestSchema } from "../src";

describe("settings", () => {
  it("defaults match the decision log", () => {
    expect(DEFAULT_SETTINGS.slotSeconds).toBe(10);
    expect(DEFAULT_SETTINGS.syncIntervalSeconds).toBe(300);
    expect(DEFAULT_SETTINGS.countThresholdMs).toBe(1000);
    expect(DEFAULT_SETTINGS.repeatIntervalMinutes).toBe(5);
    expect(DEFAULT_SETTINGS.locationMaxAgeMinutes).toBe(10);
    expect(DEFAULT_SETTINGS.locationFreshMs).toBe(15000);
    expect(DEFAULT_SETTINGS.cpmMicros).toBe(10_000_000);
    expect(DEFAULT_SETTINGS.ownerShareBps).toBe(7500);
  });
  it("are adjustable and validated", () => {
    expect(resolveSettings({ slotSeconds: 15 }).slotSeconds).toBe(15);
    expect(() => resolveSettings({ slotSeconds: 0 })).toThrow();
    expect(() => resolveSettings({ cpmMicros: 1.5 })).toThrow(); // money must be integer
  });
});

describe("rotation", () => {
  it("never repeats the same ad twice in a row with 2+ ads", () => {
    const ads = ["a", "b", "c"];
    let last: string | null = null;
    let cursor = 0;
    for (let k = 0; k < 100; k++) {
      const i = nextAdIndex(ads, last, cursor);
      expect(ads[i]).not.toBe(last);
      last = ads[i]!;
      cursor = i + 1;
    }
  });
  it("still picks the next one even if the cursor points at the last-played ad", () => {
    expect(nextAdIndex(["a", "b"], "a", 0)).toBe(1);
  });
  it("allows repeats when only one ad exists, and -1 when none", () => {
    expect(nextAdIndex(["a"], "a", 0)).toBe(0);
    expect(nextAdIndex([], null, 0)).toBe(-1);
  });
});

describe("ids", () => {
  it("generates unique, time-ordered v7 uuids", () => {
    const a = uuidv7(1000), b = uuidv7(2000);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a < b).toBe(true);
    expect(new Set(Array.from({ length: 1000 }, () => uuidv7())).size).toBe(1000);
  });
});

const baseEvent = () => ({
  schema_version: 1 as const,
  event_id: uuidv7(), installation_id: uuidv7(), sequence: 0, play_id: uuidv7(),
  ad_id: "test-01", ad_version: 1, ad_sha256: "a".repeat(64),
  started_at: "2026-11-28T14:32:10.000Z", ended_at: "2026-11-28T14:32:20.000Z", elapsed_ms: 10000,
  completed: true, incomplete_reason: null, orientation: "landscape" as const, viewport_px: [1280, 720] as [number, number],
  foreground_valid: true, camera_status: "live" as const, camera_fresh_frame_ratio: 0.98,
  location_start: { lat: 48.85, lon: 2.35, accuracy_m: 12, sampled_at: "2026-11-28T14:32:09.000Z", age_ms: 1000, source: "fresh" as const },
  location_end: null, connectivity: "offline" as const, client_version: "0.1.0",
  people_counted: null, peak_people: null, mean_people: null, faces_detected: null, motion_score: null,
  measurement_model_version: null, measurement_rule_version: null,
});

describe("play event schema v1", () => {
  it("accepts a valid completed play", () => {
    expect(PlayEventSchema.safeParse(baseEvent()).success).toBe(true);
  });
  it("requires a reason exactly when incomplete", () => {
    expect(PlayEventSchema.safeParse({ ...baseEvent(), completed: false }).success).toBe(false);
    expect(PlayEventSchema.safeParse({ ...baseEvent(), completed: false, incomplete_reason: "hidden" }).success).toBe(true);
    expect(PlayEventSchema.safeParse({ ...baseEvent(), incomplete_reason: "hidden" }).success).toBe(false);
  });
  it("rejects unknown versions and bad hashes", () => {
    expect(PlayEventSchema.safeParse({ ...baseEvent(), schema_version: 2 }).success).toBe(false);
    expect(PlayEventSchema.safeParse({ ...baseEvent(), ad_sha256: "xyz" }).success).toBe(false);
  });
});

describe("manifest", () => {
  it("rejects ads longer than 10 seconds", () => {
    const ad = { id: "x", version: 1, type: "video", sha256: "b".repeat(64), bytes: 10, duration_ms: 12000, url: "/x.mp4" };
    expect(ManifestSchema.safeParse({ manifest_version: 1, ads: [ad] }).success).toBe(false);
  });
});
