#!/usr/bin/env bash
# After an upload: does the live website answer and show the version in _site/?
#   bash tools/check-live.sh [address]
set -uo pipefail
site="${1:-https://georgianagogolan.com}"
page=$(mktemp)
want=$(grep -oE 'css/style\.css\?v=[0-9a-f]+' _site/index.html | head -n 1)
[ -n "$want" ] || { echo "::error::No built site in _site/."; exit 1; }

failed=0
for path in "" ro/ designingladolcevita/ privacy-policy/ sitemap.xml; do
  for try in 1 2 3 4; do
    code=$(curl -sS -o "$page" -w '%{http_code}' --max-time 30 "$site/$path?check=$RANDOM$RANDOM")
    [ "$code" = 200 ] && break
    [ "$try" = 4 ] || sleep 5
  done
  case "$code" in
    200) echo "OK /$path" ;;
    403|429) echo "::warning::The files are uploaded, but Cloudflare did not let GitHub open /$path (code $code). Please open $site yourself."; continue ;;
    *) echo "::error::The files are uploaded, but /$path answers with code $code."; failed=1; continue ;;
  esac
  if [ -z "$path" ] && ! grep -qF "$want" "$page"; then
    echo "::error::The files are uploaded, but the home page still shows an older version."; failed=1
  fi
done
code=$(curl -sS -o "$page" -w '%{http_code}' --max-time 30 "$site/no-such-page-$RANDOM")
if [ "$code" = 404 ] && grep -qF "Page not found" "$page"; then echo "OK own 404 page"
else echo "::warning::The own 'page not found' page is not active (code $code). See .htaccess in docs/romarg-release.md."; fi
exit $failed
