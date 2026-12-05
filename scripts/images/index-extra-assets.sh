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
# `assetPacks` in search.component.ts); test/extra-assets.test.mjs fails
# in CI if a cards/birds-<pack> directory and the index disagree.
#
# A pack named in LOCAL_ONLY is not part of the public site: its pictures are
# left out of the public build, and its index goes to a file of its own that
# only a local build reads (src/ai-pack/pictures.json), not to the index the
# site ships.
#
# Usage: scripts/images/index-extra-assets.sh [output-file] [local-only-output-file]
# (defaults to src/assets/data/extra-assets.json and src/ai-pack/pictures.json;
# works from any directory)
set -euo pipefail

PACKS=(robbie diffusion plates)

assets="$(cd "$(dirname "$0")/../../src/assets" && pwd)"
out="${1:-$assets/data/extra-assets.json}"

# The packs of PACKS that only a local build has, and where their index goes.
LOCAL_ONLY=(diffusion)
local_out="${2:-$assets/../ai-pack/pictures.json}"

# The index of the packs named, as one JSON object.
index_of() {
    for pack in "$@"; do
        dir="$assets/cards/birds-$pack"
        [ -d "$dir" ] || { echo "no such pack directory: $dir" >&2; exit 1; }
        # -n: without it jq reads the first file name as its input and `inputs`
        # only sees the rest. That is how robbie's id 10, first in the listing,
        # went missing from the index.
        (cd "$dir" && ls -1 -- *.webp) \
            | jq -nR --arg pack "$pack" '
                [inputs | sub("\\.webp$"; "") | tonumber] | sort
                | {($pack): (map({(tostring): true}) | add // {})}'
    done | jq -s 'add // {}'
}

public=()
local_only=()
# `${list[@]+"${list[@]}"}` and `${list[*]-}`: a list may be empty, and under `set -u` a bash
# older than 4.4 (the one macOS ships) takes an empty list for a variable that is not set.
for pack in ${PACKS[@]+"${PACKS[@]}"}; do
    if [[ " ${LOCAL_ONLY[*]-} " == *" $pack "* ]]; then local_only+=("$pack"); else public+=("$pack"); fi
done

index_of ${public[@]+"${public[@]}"} > "$out"
index_of ${local_only[@]+"${local_only[@]}"} > "$local_out"
