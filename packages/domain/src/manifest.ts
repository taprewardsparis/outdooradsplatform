import { z } from "zod";

/** Ad list the device downloads. Files are addressed by sha256 so the storage host can change [#18, #19]. */
export const AdSchema = z.object({
  id: z.string().min(1),
  version: z.number().int().positive(),
  type: z.enum(["image", "video"]),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  bytes: z.number().int().positive(),
  duration_ms: z.number().int().positive().max(10_000),
  url: z.string().min(1),
});
export const ManifestSchema = z.object({ manifest_version: z.literal(1), ads: z.array(AdSchema).min(1) });
export type Ad = z.infer<typeof AdSchema>;
export type Manifest = z.infer<typeof ManifestSchema>;
