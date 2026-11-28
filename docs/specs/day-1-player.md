# Day 1 — The advertising player

**Goal:** an ordinary phone or tablet, in a browser or as the Android app, plays landscape ads full screen, safely starts and stops the camera and location, and saves a record of every play on the device.

**Not in Day 1:** people counting (Day 2), server/Supabase and sync (Day 3), accounts, campaigns, money, maps, advertiser screens. Records are saved locally only.

Decision references are to `docs/decisions/decision-log.md`.

## 1. Repository scaffold
- pnpm workspace, TypeScript strict everywhere.
- `apps/app`: React + Vite. `packages/domain`: pure TS, no runtime dependencies beyond a schema validator (zod).
- Vitest for unit tests; Playwright (Chromium) for browser tests.
- No GitHub Actions workflow in Day 1 (#25, #25a). Typecheck, unit tests and browser tests are run inside the Claude Code session; the PR lists the exact commands run and their real output summary.
- Web hosting is Cloudflare (Workers with static assets, connected to this repo; builds run on Cloudflare) (#26). The repo must deploy there with **build command `pnpm build`** and **deploy command `npx wrangler deploy`** from the repo root. Add a root `wrangler.jsonc`: `name` matching the Cloudflare project, a current `compatibility_date`, and `assets: { directory: "apps/app/dist", not_found_handling: "single-page-application" }`. No Worker script, no secrets. Add `.nvmrc` pinning Node 22 and commit `pnpm-lock.yaml`.
- Android: Capacitor project under `apps/app/android`. The debug APK is built inside the Claude Code session and handed to the founder as a file (#11, #25).
- Fill in the Commands section of `CLAUDE.md`.

## 2. Player behaviour
| Area | Requirement |
|---|---|
| Start | One **Start** button. First time only: one explanation screen (camera counts people on the device, nothing is recorded or sent; location used to match ads to the area). Then request front camera and location. |
| Permissions denied | Clear message saying what is missing; no playback marked as valid. |
| Orientation | Landscape only (#22). In portrait: pause within 1 s, show "Rotate your device", resume on landscape. The play interrupted by rotation is saved as incomplete. |
| Screen awake | Web: Screen Wake Lock API, re-requested if released. Android: native keep-awake plugin. Diagnostics shows whether it is held. |
| Hidden / locked | On hide or lock: end the current play as incomplete, release the camera within 2 s. On return: user taps Start again (no silent restart). |
| Stop | Ends playback, stops camera and location (camera light off). |
| Slots | 10-second slots. Images shown 10 s; videos muted, max 10 s, never looped into an extra play. Letterbox, never stretch. |
| Rotation | Simple round-robin; never the same ad twice in a row if another is available (#22). |
| Camera | Opened and kept live during playback (frames are read for health only on Day 1; counting comes Day 2). Detect a stalled camera: no new frame for >2 s → status "camera unavailable". No frame is ever stored or sent (#15). |

## 3. Ads and caching
- 5 test ads in the repo (3 images 16:9, 2 muted MP4 ≤10 s, small files), described by a static `test-manifest.json` served with the app: id, version, sha256, size, duration, type, URL.
- Download once, store by sha256 (Cache API), verify hash; a file with a wrong hash is not played.
- After first load, playback works with no connection (installable PWA with service worker on web).
- Storage is addressed only by hash, so the source can later be Supabase or R2 by configuration (#18, #19).

## 4. Location
- Watch position while playing. For every play: a sample at start and at end — latitude, longitude, accuracy (m), timestamp, age (ms), source (`fresh` or `last_known`) (#7).
- With no fresh fix, use the last known one and record its age. Billability rules (#8) are **not** applied on the device; just record.

## 5. Play record (event schema v1, in `packages/domain`)
- Defined with zod; exported TS type; `schema_version: 1`.
- Fields: `event_id` (UUIDv7), `installation_id` (random, generated once per install), `sequence` (per installation, increasing), `play_id`, `ad_id`, `ad_version`, `ad_sha256`, `started_at`, `ended_at`, `elapsed_ms`, `completed` (bool), `incomplete_reason` (`rotation` | `hidden` | `stop` | `error` | null), `orientation`, `viewport_px`, `foreground_valid`, `camera_status` (`live` | `unavailable` | `denied`), `camera_fresh_frame_ratio`, `location_start`, `location_end`, `connectivity` (`online` | `offline`), `client_version`, and **counting fields present but null** (filled on Day 2: `people_counted`, `peak_people`, `mean_people`, `faces_detected`, `motion_score`, `measurement_model_version`, `measurement_rule_version`).
- Each record is saved to IndexedDB **before the next play starts**. If saving fails, stop playback and show an error.
- Settings (slot length, camera-stall threshold) come from one settings module, not scattered constants.

## 6. Diagnostics panel
Toggle on the player screen showing: current ad and slot timer, orientation, wake lock held, camera status and fresh-frame ratio, location (accuracy, age, source), connection state, plays saved, last record (JSON).

## 7. Tests (run in the Claude Code session; results reported in the PR)
- Unit: event schema validation; rotation never repeats with ≥2 ads; settings defaults.
- Browser (Playwright, fake camera via Chromium fake media stream, mocked geolocation):
  1. Start → ads play in landscape, one record saved per completed slot.
  2. Portrait viewport → pause + rotate prompt; landscape → resume; interrupted play saved as incomplete.
  3. Page hidden → play ends incomplete, camera track stopped.
  4. Stop → camera track stopped, location watch cleared.
  5. Go offline after first load → ads keep playing and records keep saving.
  6. Location mock stops updating → records use `last_known` with growing age.
  7. **No image data leaves the device:** capture every request during a session; fail if any request body contains image/video data or is sent anywhere except fetching the app and ad files.

## 8. Acceptance criteria
| # | Criterion | Check |
|---|---|---|
| 1 | Typecheck, unit and browser tests all pass, run in the session; PR shows commands and results | Review |
| 2 | Debug APK built in the session, delivered as a file, installable on an Android device | Founder device test |
| 3 | On an iPhone/iPad (Safari, via the test link) and on Android: Start, ads play landscape, rotate/lock/Stop behave as in section 2, camera light goes off on Stop | Founder device test |
| 4 | Airplane mode after first load: ads keep playing; plays-saved counter keeps rising | Founder device test |
| 5 | Diagnostics shows location with age and source on every play | Founder device test |
| 6 | PR description lists tests actually run with results, known limitations (e.g. iOS wake-lock behaviour), and open questions | Review |

## 9. Needed from the founder for the device test
- A test link over HTTPS (needed for camera on iPhone): Cloudflare connected to this repo, deploying from main only (#26, #26a).
- Devices: one iPhone or iPad, one Android phone or tablet.
