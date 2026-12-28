#!/usr/bin/env bash
# Assemble the site in _site/: llama.cpp's web UI, the astrology layer, and the model.
#
#   MODEL_NAME="Qwen3 0.6B" scripts/build.sh model.gguf
#   scripts/build.sh model-00001-of-00003.gguf model-00002-of-00003.gguf model-00003-of-00003.gguf
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="$ROOT/_site"
MODULES="$ROOT/node_modules"
CACHE="$ROOT/.cache"

# llama.cpp's prebuilt web UI, pinned by build number and checksum.
UI_VERSION="b11802"
UI_SHA256="6551ca5aa1c8bed118e7e777fc2ce6776f69ee62da4f6fe2d79224ff43fd30a2"
UI_URL="https://huggingface.co/buckets/ggml-org/llama-ui/resolve/$UI_VERSION/dist.tar.gz?download=true"
UI_LICENSE="https://raw.githubusercontent.com/ggml-org/llama.cpp/$UI_VERSION/LICENSE"

[[ $# -ge 1 ]] || { echo "usage: scripts/build.sh MODEL.gguf [MORE_SPLITS.gguf ...]" >&2; exit 1; }
[[ -d "$MODULES" ]] || { echo "run 'npm ci' first" >&2; exit 1; }

mkdir -p "$CACHE"
archive="$CACHE/llama-ui-$UI_VERSION.tar.gz"
verified() { [[ -f "$archive" && "$(sha256sum "$archive" | cut -d' ' -f1)" == "$UI_SHA256" ]]; }
if ! verified; then
  curl -fsSL -o "$archive" "$UI_URL"
  verified || { echo "llama.cpp UI checksum mismatch" >&2; exit 1; }
fi

rm -rf "$OUT"
mkdir -p "$OUT"
tar -xzf "$archive" -C "$OUT"
rm -f "$OUT"/workbox-*.js

# The UI registers ./sw.js; making it coi-serviceworker gives cross-origin isolation for threads.
cp "$MODULES/coi-serviceworker/coi-serviceworker.min.js" "$OUT/sw.js"

# Load the astrology layer before the UI starts.
awk -v snippet="$ROOT/scripts/head.html" '{ print } /<head>/ && !done { while ((getline line < snippet) > 0) print line; done = 1 }' \
  "$OUT/index.html" > "$OUT/index.tmp" && mv "$OUT/index.tmp" "$OUT/index.html"

# The app's name when installed.
node -e '
  const fs = require("fs");
  const file = process.argv[1];
  const manifest = JSON.parse(fs.readFileSync(file, "utf8"));
  Object.assign(manifest, { name: "Astrology Chat", short_name: "Astrology Chat", description: "Ask questions about your Vedic birth chart." });
  fs.writeFileSync(file, JSON.stringify(manifest));
' "$OUT/manifest.webmanifest"

mkdir -p "$OUT/vendor/wllama/compat" "$OUT/model"
cp -r "$ROOT/js" "$ROOT/css" "$OUT/"
cp "$MODULES/astronomy-engine/esm/astronomy.js" "$OUT/vendor/"
cp "$MODULES/@wllama/wllama/esm/index.js" "$MODULES/@wllama/wllama/esm/wasm/wllama.wasm" "$OUT/vendor/wllama/"
# Safari runs wllama's compat build, which wllama would otherwise fetch from a CDN.
cp "$MODULES/@wllama/wllama-compat/wasm/wllama.js" "$MODULES/@wllama/wllama-compat/wasm/wllama.wasm" "$OUT/vendor/wllama/compat/"
cp "$MODULES/@wllama/wllama/LICENCE" "$OUT/vendor/wllama/LICENSE"
cp "$MODULES/coi-serviceworker/LICENSE" "$OUT/vendor/coi-serviceworker-LICENSE"
curl -fsSL -o "$OUT/vendor/llama-ui-LICENSE" "$UI_LICENSE"

files=()
bytes=0
for f in "$@"; do
  cp "$f" "$OUT/model/"
  files+=("\"$(basename "$f")\"")
  bytes=$((bytes + $(wc -c < "$f")))
done
name="${MODEL_NAME:-$(basename "$1" .gguf)}"
printf '{ "name": "%s", "bytes": %d, "files": [%s] }\n' "$name" "$bytes" "$(IFS=,; echo "${files[*]}")" > "$OUT/model/model.json"

echo "Built $OUT (llama.cpp UI $UI_VERSION, $name, $((bytes / 1000000)) MB)"
