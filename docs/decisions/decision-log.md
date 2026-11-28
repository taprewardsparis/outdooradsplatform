# Decision log

Each entry is tagged **FOUNDER** (founder's decision — fixed) or **ADVISOR DEFAULT** (proposed setting, changeable with a logged reason). The Blueprint v1.0 is the background reference; where this log differs, this log wins.

## 2026-11-28

| # | Topic | Decision | Source |
|---|---|---|---|
| 1 | Build speed | The full MVP software is built in about one week. Scope is cut to fit, not stretched. | FOUNDER |
| 2 | Foundation | Build exact money, idempotent events, allowances and PostGIS from the first commit. Defer table partitioning, async ingest and H3 until volume needs them. | FOUNDER (scale-ready foundation) + ADVISOR (what to defer) |
| 3 | What is billed | People detected in front of the screen. No proof of attention required. Faces and motion are recorded as supporting fields only. | FOUNDER |
| 4 | Counting threshold | A person counts once per play after 1 cumulative second. Setting, changeable without an app update. | FOUNDER |
| 5 | No caps | No cap on the number of people counted per play or on earnings. | FOUNDER |
| 6 | Repeat rule | A person continuously present across consecutive plays (e.g. the owner, a seated customer) is counted again only every N minutes. Must tell a person who stays apart from a queue cycling through a similar spot. | FOUNDER (adopt rule) |
| 6a | Repeat interval | N = 5 minutes, as a setting. | ADVISOR DEFAULT |
| 7 | Location | Location sampled at the start and end of every play. With no fresh fix, the last known fix is used. | FOUNDER |
| 8 | Location age limit | A play using a last-known fix is billable only if the fix is younger than a set age, or the device has been stationary. | FOUNDER (adopt rule) |
| 8a | Location age value | 10 minutes, as a setting. | ADVISOR DEFAULT |
| 9 | Apps | One codebase and one set of screens for everyone; first-run choice of Advertise or Earn; same account can do both. | FOUNDER |
| 10 | Store listings | Whether the stores see one app or two builds of the same code: decide before iOS submission (Milestone 7). | OPEN — advisor recommends two listings for iOS only |
| 11 | Android | Android from Milestone 1, from the same code (Capacitor). | FOUNDER |
| 12 | Collecting money | The company collects all advertiser money as merchant (e.g. Stripe Checkout). No per-connected-account marketplace product. | FOUNDER |
| 13 | Paying owners | The company pays owners on its own payout schedule through a simple payout route (e.g. PayPal or bank transfer, batch). The ledger decides who is owed what. | FOUNDER |
| 14 | Law and market | Out of scope for now. No launch market selected. Not to slow the build. | FOUNDER |
| 15 | Privacy | No camera images or audio ever stored or leave the device. | FOUNDER |
| 16 | Hosting | Supabase (database with PostGIS, logins, server functions) on the free plan while building; Pro plan before real money. Web app on free static hosting. No separate server for now. | FOUNDER |
| 17 | Cost principle | Spend nothing that isn't needed now, but make no cheap choice that becomes expensive to undo later. | FOUNDER |
| 18 | Portability rules | Business rules in plain TypeScript, not vendor-specific code; standard Postgres + PostGIS; ad files addressed by content hash so storage can be swapped by configuration; logins exportable. | ADVISOR DEFAULT |
| 19 | Ad media storage | Supabase storage during build and internal testing (throwaway test data). Switch to a no-download-fee store (e.g. Cloudflare R2) before onboarding real outside customers; test data may be deleted rather than migrated. | FOUNDER |
| 20 | Media size | Uploaded ads are converted to small device versions (e.g. 720p, low bitrate); each device downloads each file once and caches it. | ADVISOR DEFAULT |
| 21 | Repository | github.com/taprewardsparis/outdooradsplatform (private). | FOUNDER |
| 22 | Slot and rotation | 10-second slots (adjustable setting); simple rotation; never the same ad twice in a row when another is eligible. | FOUNDER |
| 23 | Sync interval | Every 5 minutes (adjustable setting), plus on reconnect and on Stop. | FOUNDER |
| 24 | Pricing | Fixed CPM, $10 starting default; owner 75% / platform 25%. Adjustable settings. | FOUNDER |
| 25 | GitHub spend | Don't rely on GitHub Actions or use them frivolously; use them when they make sense. By default, tests run inside the Claude Code session and their real results are written in the PR, and the Android build is produced in the session. Merge only finished, reviewed slices — no throwaway branches or merges. | FOUNDER |
| 25a | Adding a workflow | Any GitHub Actions workflow is proposed in a PR with its reason and expected monthly minutes, never triggered on every push, and added only after founder approval. | ADVISOR DEFAULT |
| 26 | Web test hosting | Cloudflare (free), building on Cloudflare's side, production deploys only from main, no builds for other branches. Supabase does not host web apps. | FOUNDER |
| 26a | Cloudflare product | Workers with static assets (Cloudflare's current default flow) rather than the legacy Pages flow, to avoid a later migration. | ADVISOR DEFAULT |
| 27 | Fresh vs last-known location | A fix younger than 15 s is recorded as `fresh`, older as `last_known` (setting `locationFreshMs`). Recording only; billability is #8. | ADVISOR DEFAULT |
| 28 | Short video ads | A video shorter than the slot plays once and holds its last frame until the slot ends; never looped into an extra play. | ADVISOR DEFAULT (Blueprint 8.3) |
| 29 | Android test builds | Cloud Claude Code sessions cannot reach Google's Android build servers, so the APK cannot be built in-session. | OPEN — see `docs/proposals/android-build.md` |
