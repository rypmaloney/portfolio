#!/bin/sh
# Screenshot the page with headless Chrome.
# usage: tools/shoot.sh <out.png> [query, no leading ?] [scheme: 1 light, 0 dark] [width] [height]
#   tools/shoot.sh /tmp/a.png "t=0.3" 0 1440 900
# ?t=<0..1> scrolls the page to that fraction for the ribbon; charts read ?t as seconds.
# No --virtual-time-budget: it made captures hang (2026-12-09).
ROOT=$(cd "$(dirname "$0")/.." && pwd)
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars --timeout=8000 \
  --blink-settings=preferredColorScheme=${3:-1} --window-size=${4:-1440},${5:-900} \
  --screenshot="$1" "file://$ROOT/index.html?$2" 2>/dev/null | tail -1
