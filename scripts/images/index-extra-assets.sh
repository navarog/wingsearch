#!/usr/bin/env bash
# Regenerates src/assets/data/extra-assets.json, the index of which card ids each
# alternative art pack covers. getBirdSilhouette() only loads a pack's image for an
# id listed here, so a drawing that is on disk but missing from the index is never
# shown, and an id listed without a file shows a broken card.
#
# The app requests .webp only, so the index is built from the .webp files; the .png
# masters next to them are not shipped. Keys are written in numeric order.
#
# Every pack is regenerated on each run. Add a new pack to PACKS (and to
# `assetPacks` in search.component.ts); src/app/store/extra-assets.test.mjs fails
# in CI if a cards/birds-<pack> directory and the index disagree.
#
# Usage: scripts/images/index-extra-assets.sh [output-file]
# (defaults to src/assets/data/extra-assets.json; works from any directory)
set -euo pipefail

PACKS=(robbie diffusion)

assets="$(cd "$(dirname "$0")/../../src/assets" && pwd)"
out="${1:-$assets/data/extra-assets.json}"

for pack in "${PACKS[@]}"; do
    dir="$assets/cards/birds-$pack"
    [ -d "$dir" ] || { echo "no such pack directory: $dir" >&2; exit 1; }
    # -n: without it jq reads the first file name as its input and `inputs`
    # only sees the rest. That is how robbie's id 10, first in the listing,
    # went missing from the index.
    (cd "$dir" && ls -1 -- *.webp) \
        | jq -nR --arg pack "$pack" '
            [inputs | sub("\\.webp$"; "") | tonumber] | sort
            | {($pack): (map({(tostring): true}) | add // {})}'
done | jq -s 'add' > "$out"
