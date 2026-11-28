import { ManifestSchema, type Ad, type Manifest } from "@oap/domain";

/**
 * Ad files are stored by content hash (sha256), so the source host can change by configuration
 * (decision #18/#19). Each file is downloaded once, verified, and replayed from the cache offline.
 */
const CACHE = "oap-ads-v1";
const MANIFEST_URL = "/test-manifest.json";
const MANIFEST_KEY = "/__oap/manifest.json";
const hashKey = (sha: string) => `/__oap/ad/${sha}`;

async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Network first; falls back to the last manifest saved on the device. */
export async function loadManifest(): Promise<Manifest> {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(MANIFEST_URL, { cache: "no-store" });
    if (!res.ok) throw new Error(`manifest ${res.status}`);
    const json = await res.json();
    const manifest = ManifestSchema.parse(json);
    await cache.put(MANIFEST_KEY, new Response(JSON.stringify(manifest), { headers: { "content-type": "application/json" } }));
    return manifest;
  } catch (err) {
    const cached = await cache.match(MANIFEST_KEY);
    if (!cached) throw err;
    return ManifestSchema.parse(await cached.json());
  }
}

export interface PlayableAd extends Ad {
  objectUrl: string;
}

/** Ensure every ad is cached and its hash verified. Ads failing verification are skipped (never played). */
export async function prepareAds(manifest: Manifest): Promise<{ ready: PlayableAd[]; rejected: string[] }> {
  const cache = await caches.open(CACHE);
  const ready: PlayableAd[] = [];
  const rejected: string[] = [];
  for (const ad of manifest.ads) {
    try {
      let res = await cache.match(hashKey(ad.sha256));
      if (!res) {
        const net = await fetch(ad.url);
        if (!net.ok) throw new Error(`download ${net.status}`);
        const buf = await net.arrayBuffer();
        if ((await sha256Hex(buf)) !== ad.sha256) throw new Error("hash mismatch");
        await cache.put(hashKey(ad.sha256), new Response(buf, { headers: { "content-type": net.headers.get("content-type") ?? "" } }));
        res = await cache.match(hashKey(ad.sha256));
      }
      const buf = await res!.arrayBuffer();
      if ((await sha256Hex(buf)) !== ad.sha256) throw new Error("cached hash mismatch");
      const type = ad.type === "video" ? "video/mp4" : "image/jpeg";
      ready.push({ ...ad, objectUrl: URL.createObjectURL(new Blob([buf], { type })) });
    } catch {
      rejected.push(ad.id);
    }
  }
  return { ready, rejected };
}
