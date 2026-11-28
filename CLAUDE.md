# CLAUDE.md — Outdoor Ads Platform ("AdSense for the physical world")

Software-only ad network: people turn screens they already own into paid ad screens; businesses buy
measured exposures in an area they draw on a map. Server decides money and rules; devices play ads,
count people on-device, work offline and sync in batches.

## Read before every task
1. `docs/decisions/decision-log.md` — binding decisions. Entries tagged **FOUNDER** are fixed; **ADVISOR DEFAULT** are settings you may tune only with a logged reason. Never silently change either.
2. The spec for your task in `docs/specs/`.
3. Existing code. Extend, don't duplicate.

## Non-negotiables
- **No camera images or audio ever stored, logged or sent.** Only numbers leave the device. A test enforces this.
- **Money** in integer micro-units, never floats. Server decides every charge and payout; never trust client money fields.
- **Every play/event has a unique ID.** Re-sending the same event must have exactly one effect.
- **Counting thresholds, repeat interval, location age limit, sync interval** are settings, not constants.
- **Landscape-only** playback. One active earning device per account (data model allows more later).
- **Business rules live in plain TypeScript in `packages/domain`** (no Node-only or vendor-only imports) so they run in the browser, Android, and Supabase functions alike.
- **GitHub spend:** run tests in your session and report real results in the PR; don't rely on GitHub Actions. Propose a workflow only when it clearly makes sense, with its reason and expected minutes, never on every push, and add it only after founder approval. No throwaway branches or merges.
- No secrets in the repo. Test/sandbox payment keys only. Never deploy to stores, charge, or pay out without explicit founder approval.
- Don't build deferred features (see decision log and `docs/decisions/deferred.md` when it exists).

## Layout (grows only when needed)
```
apps/app/          one app for everyone (React + Vite + TS); Capacitor wraps it for Android
packages/domain/   shared types, event schema, counting/billing/money rules (pure TS)
supabase/          migrations and server functions (from Day 3)
docs/decisions/    decision log (dated, tagged FOUNDER / ADVISOR DEFAULT)
docs/specs/        one spec per slice, with acceptance criteria
docs/device-tests/ scripts and results of real-device runs
```

## How to work
- One slice = one branch = one pull request. The PR description states: scope, files changed, tests run **with their actual results**, known limitations, anything left open.
- A change to any decision goes into `docs/decisions/decision-log.md` in the same PR, tagged with its source.
- Write tests first for domain rules. Run the tests; never claim they pass without running them.
- Keep it simple. If a choice adds a service, account, key or framework, stop and flag it in the PR instead of adding it.

## Commands
Requires Node 22 and pnpm (version pinned in `package.json`).
```
pnpm install                         # install everything
pnpm dev                             # dev server (camera needs https or localhost)
pnpm typecheck                       # TypeScript checks, all packages
pnpm test                            # unit tests (packages/domain)
pnpm test:browser                    # browser tests: builds, serves, runs Playwright with a fake camera
                                     #   uses system Chrome; override with CHROME_PATH=/path/to/chrome
pnpm build                           # production web build -> apps/app/dist (what Cloudflare deploys)
scripts/make-test-ads.sh             # regenerate the 5 synthetic test ads + test-manifest.json (needs ffmpeg)
pnpm --filter @oap/app android:sync  # build web + copy into the Android project (apps/app/android)
cd apps/app/android && ./gradlew assembleDebug   # debug APK (needs Android SDK; not available in cloud sessions)
```
Testing tip: any setting can be overridden in the URL for testing, e.g. `/?slotSeconds=3`.
