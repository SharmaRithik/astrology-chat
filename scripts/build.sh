#!/usr/bin/env bash
# Assemble the static site in _site/.
#
#   MODEL_NAME="Qwen3 0.6B" scripts/build.sh model.gguf
#   scripts/build.sh model-00001-of-00003.gguf model-00002-of-00003.gguf model-00003-of-00003.gguf
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="$ROOT/_site"
MODULES="$ROOT/node_modules"

[[ $# -ge 1 ]] || { echo "usage: scripts/build.sh MODEL.gguf [MORE_SPLITS.gguf ...]" >&2; exit 1; }
[[ -d "$MODULES" ]] || { echo "run 'npm ci' first" >&2; exit 1; }

rm -rf "$OUT"
mkdir -p "$OUT/vendor/wllama" "$OUT/model"
cp -r "$ROOT/index.html" "$ROOT/css" "$ROOT/js" "$OUT/"
cp "$MODULES/astronomy-engine/esm/astronomy.js" "$OUT/vendor/"
cp "$MODULES/@wllama/wllama/esm/index.js" "$MODULES/@wllama/wllama/esm/wasm/wllama.wasm" "$OUT/vendor/wllama/"
cp "$MODULES/@wllama/wllama/LICENCE" "$OUT/vendor/wllama/LICENSE"
cp "$MODULES/coi-serviceworker/coi-serviceworker.min.js" "$OUT/coi-serviceworker.js"
cp "$MODULES/coi-serviceworker/LICENSE" "$OUT/vendor/coi-serviceworker-LICENSE"

files=()
bytes=0
for f in "$@"; do
  cp "$f" "$OUT/model/"
  files+=("\"$(basename "$f")\"")
  bytes=$((bytes + $(stat -c %s "$f")))
done
name="${MODEL_NAME:-$(basename "$1" .gguf)}"
printf '{ "name": "%s", "bytes": %d, "files": [%s] }\n' "$name" "$bytes" "$(IFS=,; echo "${files[*]}")" > "$OUT/model/model.json"

echo "Built $OUT ($name, $((bytes / 1000000)) MB)"
