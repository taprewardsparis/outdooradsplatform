import { z } from "zod";

export const LocationSampleSchema = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  accuracy_m: z.number().nonnegative(),
  sampled_at: z.string().datetime(),
  age_ms: z.number().int().nonnegative(),
  source: z.enum(["fresh", "last_known"]),
});
export type LocationSample = z.infer<typeof LocationSampleSchema>;

export const IncompleteReason = z.enum(["rotation", "hidden", "stop", "error"]);

/** Event schema v1: one record per ad play. A client report, never a financial entry. */
export const PlayEventSchema = z.object({
  schema_version: z.literal(1),
  event_id: z.string().uuid(),
  installation_id: z.string().uuid(),
  sequence: z.number().int().nonnegative(),
  play_id: z.string().uuid(),
  ad_id: z.string().min(1),
  ad_version: z.number().int().positive(),
  ad_sha256: z.string().regex(/^[0-9a-f]{64}$/),
  started_at: z.string().datetime(),
  ended_at: z.string().datetime(),
  elapsed_ms: z.number().int().nonnegative(),
  completed: z.boolean(),
  incomplete_reason: IncompleteReason.nullable(),
  orientation: z.enum(["landscape", "portrait"]),
  viewport_px: z.tuple([z.number().int(), z.number().int()]),
  foreground_valid: z.boolean(),
  camera_status: z.enum(["live", "unavailable", "denied"]),
  camera_fresh_frame_ratio: z.number().min(0).max(1),
  location_start: LocationSampleSchema.nullable(),
  location_end: LocationSampleSchema.nullable(),
  connectivity: z.enum(["online", "offline"]),
  client_version: z.string(),
  // Counting fields: present, null until Day 2.
  people_counted: z.number().int().nonnegative().nullable(),
  peak_people: z.number().int().nonnegative().nullable(),
  mean_people: z.number().nonnegative().nullable(),
  faces_detected: z.number().int().nonnegative().nullable(),
  motion_score: z.number().nonnegative().nullable(),
  measurement_model_version: z.string().nullable(),
  measurement_rule_version: z.string().nullable(),
}).refine((e) => e.completed === (e.incomplete_reason === null), {
  message: "incomplete_reason must be set exactly when completed is false",
});
export type PlayEvent = z.infer<typeof PlayEventSchema>;
