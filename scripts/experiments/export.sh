#!/usr/bin/env bash
# Produce a detached source directory, never edit this checkout or deploy anything.
set -euo pipefail
ref=${1:-HEAD}
label=${2:-m1}
[[ "$label" =~ ^(m0|m1)(-[a-z0-9-]{1,36})?$ ]] || exit 2
sha=$(git rev-parse --verify --end-of-options "$ref^{commit}")
dir=$(mktemp -d)
git archive "$sha" | tar -xC "$dir"
grep -q "name: 'songlist-qk" "$dir/cloudflare.config.ts"
sed -i "s/name: 'songlist-qk[^']*'/name: 'songlist-qk-cold-${label%%-*}'/" "$dir/cloudflare.config.ts"
entry="$dir/src/hooks.server.ts"
if [[ -f "$entry" ]]; then
  grep -q '^export const handle: Handle =' "$entry"
  sed -i 's/^export const handle: Handle =/const application: Handle =/' "$entry"
else
  echo 'const application: ProbeHandle = ({event,resolve}) => resolve(event);' > "$entry"
fi
sed "s/EXPERIMENT/$label/" scripts/experiments/cold-start.ts.txt >> "$entry"
echo "$dir"
