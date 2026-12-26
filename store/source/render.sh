#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
shell=$(ls -d "$HOME"/Library/Caches/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell | tail -1)
shoot() { "$shell" --hide-scrollbars --allow-file-access-from-files --default-background-color=00000000 --window-size="$2" --screenshot="$PWD/../$3" "file://$PWD/$1" 2>/dev/null; }
for n in 1 2 3 4 5; do shoot "images.html#s$n" 1280,800 "screenshot-$n.png"; done
shoot images.html#tile 440,280 promo-small.png
shoot images.html#marquee 1400,560 promo-marquee.png
for n in 16 32 48 128; do
  size=$([ "$n" = 128 ] && echo 96 || echo "$n")
  echo "<style>*{margin:0}body{padding:$(((n - size) / 2))px}img{display:block;width:${size}px}</style><img src=logo.svg>" > icon.html
  shoot icon.html 512,512 icon.png
  magick ../icon.png -crop "${n}x${n}+0+0" +repage "../../extension/icons/icon$n.png"
done
rm icon.html ../icon.png
