#!/usr/bin/env bash
# Generates the 5 synthetic test ads (3 images, 2 muted videos <=10 s) and the test manifest.
# Test data only — never real advertiser content.
set -euo pipefail
cd "$(dirname "$0")/../apps/app/public"
mkdir -p ads
FONT=$(fc-match -f '%{file}' 'Inter:bold')
img() { # id bg headline sub
  ffmpeg -loglevel error -y -f lavfi -i "color=c=$2:s=1280x720:d=1" \
    -vf "drawtext=fontfile=$FONT:text='$3':fontcolor=white:fontsize=84:x=(w-tw)/2:y=(h-th)/2-50,drawtext=fontfile=$FONT:text='$4':fontcolor=white@0.85:fontsize=40:x=(w-tw)/2:y=(h/2)+50,drawtext=fontfile=$FONT:text='TEST AD $1':fontcolor=white@0.6:fontsize=26:x=40:y=40" \
    -frames:v 1 -q:v 4 "ads/test-0$1.jpg"
}
vid() { # id bg headline
  ffmpeg -loglevel error -y -f lavfi -i "color=c=$2:s=1280x720:d=8:r=24" \
    -vf "drawtext=fontfile=$FONT:text='$3':fontcolor=white:fontsize=80:x=(w-tw)/2:y=(h-th)/2,drawtext=fontfile=$FONT:text='TEST AD $1  %{eif\:t\:d}s':fontcolor=white@0.7:fontsize=28:x=40:y=40,drawbox=x=0:y=ih-16:w=iw*t/8:h=16:color=white@0.8:t=fill" \
    -an -c:v libx264 -profile:v baseline -pix_fmt yuv420p -b:v 400k -movflags +faststart "ads/test-0$1.mp4"
}
img 1 0x1d4ed8 "Discover something local" "Your next favourite place is nearby"
img 2 0x047857 "Fresh coffee, 2 minutes away" "Show this screen for 10 percent off"
img 3 0xb45309 "New gym around the corner" "First week free"
vid 4 0x7c3aed "Live music tonight"
vid 5 0xbe123c "Big weekend sale"
node --input-type=module -e '
import { createHash } from "node:crypto"; import { readFileSync, writeFileSync, statSync } from "node:fs";
const ads = [1,2,3,4,5].map(n => { const isVid = n > 3; const f = `ads/test-0${n}.${isVid ? "mp4" : "jpg"}`; const buf = readFileSync(f);
  return { id: `test-0${n}`, version: 1, type: isVid ? "video" : "image", sha256: createHash("sha256").update(buf).digest("hex"), bytes: statSync(f).size, duration_ms: isVid ? 8000 : 10000, url: "/" + f }; });
writeFileSync("test-manifest.json", JSON.stringify({ manifest_version: 1, ads }, null, 2) + "\n");
console.log(ads.map(a => `${a.id} ${a.type} ${a.bytes}B`).join("\n"));'
