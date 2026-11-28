# Proposal: how to produce the Android test app (APK)

**Status: OPEN — founder decision needed (decision log #29). Nothing below has been added to the repo.**

## Problem
The cloud environment where Claude Code builds and tests this project cannot download Google's Android build tools
(dl.google.com and the Maven/Gradle servers are blocked). The Android project itself is in the repo
(`apps/app/android`) and is complete; it just cannot be compiled from here.

## Options
| Option | Cost | Effort for the founder | Notes |
|---|---|---|---|
| **A. One manual GitHub Actions workflow** ("Build Android test app"), run only when the founder clicks *Run workflow* | Free within GitHub's included minutes: estimated 6–8 min per run; ~1 run per working day ≈ 40–60 min/month of the 2,000 included | Click one button on GitHub, download the APK file | Never runs automatically, never on push (decision #25, #25a). |
| B. Build on the founder's own computer | Free | Install Android Studio (several GB), open the project, build | Hardest for a non-technical user. |
| C. Skip the Android app until later | Free | None | Test on Android in Chrome via the web link instead; the native app (stronger keep-awake, storage) is tested later. |

## Advisor recommendation
**A** — it is the case decision #25 allows ("when it makes sense"): the only way to produce the app from this setup,
manual-only, and a small fraction of the free allowance. Chrome on Android via the web link (option C) can be used
immediately in the meantime.
