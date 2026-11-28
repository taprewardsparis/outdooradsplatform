# Day 1 device test script (founder)

Use the test link (Cloudflare) on an iPhone/iPad in Safari, and on Android in Chrome (and the Android app once available).
Record results in the table at the bottom. Takes about 15 minutes.

| # | Do this | Expect |
|---|---|---|
| 1 | Open the test link, tap **Start** | Explanation screen (first time only), then camera + location permission prompts |
| 2 | Allow both | Ads play full screen, landscape, 10 s each, no ad twice in a row |
| 3 | Tap **Info** | Diagnostics: camera `live`, location with accuracy and age, screen kept awake `yes`, plays saved rising |
| 4 | Rotate to portrait | Within ~1 s: ads stop, "Rotate your device" shown. Rotate back: ads resume |
| 5 | Lock the screen or switch app, come back | Playback stopped with a message; camera light off; tap Start to continue |
| 6 | Turn on airplane mode while playing, wait 2 minutes | Ads keep playing; plays saved keeps rising; connection `offline` |
| 7 | Tap **Stop** | Back to home screen; camera light goes off |
| 8 | Optional long run: plug in, leave playing 1 h (then 4 h) | Note whether it stopped, got hot, or the screen went dark |

## Results
| Device / browser | Steps passed | Problems seen | Long run (time, heat, battery) |
|---|---|---|---|
| | | | |
