import { z } from "zod";

/**
 * Every tunable number lives here (CLAUDE.md: settings, not constants).
 * Source of each default is the decision log number in brackets.
 */
export const SettingsSchema = z.object({
  /** Ad slot length in seconds [#22, FOUNDER: adjustable]. */
  slotSeconds: z.number().int().min(3).max(60),
  /** Batch sync interval in seconds [#23, FOUNDER: adjustable]. Used from Day 3. */
  syncIntervalSeconds: z.number().int().min(30).max(3600),
  /** Camera counts as stalled after this many ms with no new frame [Day 1 spec]. */
  cameraStallMs: z.number().int().min(500).max(10000),
  /** A person counts once per play after this many cumulative ms [#4, FOUNDER]. Used from Day 2. */
  countThresholdMs: z.number().int().min(100).max(10000),
  /** Continuous presence across plays is recounted every N minutes [#6, #6a]. Used from Day 2. */
  repeatIntervalMinutes: z.number().min(0.5).max(120),
  /** A location fix younger than this is recorded as "fresh", older as "last_known" [Day 1 spec; ADVISOR DEFAULT]. */
  locationFreshMs: z.number().int().min(1000).max(600000),
  /** Last-known location billable only if younger than this [#8, #8a]. Applied server-side from Day 3. */
  locationMaxAgeMinutes: z.number().min(1).max(120),
  /** Fixed CPM in micro-units of the currency [#24, FOUNDER]. */
  cpmMicros: z.number().int().positive(),
  /** Owner share in basis points [#24, FOUNDER]. 7500 = 75%. */
  ownerShareBps: z.number().int().min(0).max(10000),
});

export type Settings = z.infer<typeof SettingsSchema>;

export const DEFAULT_SETTINGS: Settings = Object.freeze({
  slotSeconds: 10,
  syncIntervalSeconds: 300,
  cameraStallMs: 2000,
  countThresholdMs: 1000,
  repeatIntervalMinutes: 5,
  locationFreshMs: 15000,
  locationMaxAgeMinutes: 10,
  cpmMicros: 10_000_000, // $10.00
  ownerShareBps: 7500,
});

/** Merge partial overrides onto defaults and validate the result. */
export function resolveSettings(overrides: Partial<Settings> = {}): Settings {
  return SettingsSchema.parse({ ...DEFAULT_SETTINGS, ...overrides });
}
