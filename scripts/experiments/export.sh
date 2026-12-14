#!/usr/bin/env bash
# Produce a detached source directory, never edit this checkout or deploy anything.
set -euo pipefail
ref=${1:-HEAD}
label=${2:-test}
[[ "$label" =~ ^[a-zA-Z0-9_-]{1,40}$ ]] || exit 2
sha=$(git rev-parse --verify --end-of-options "$ref^{commit}")
dir=$(mktemp -d)
git archive "$sha" | tar -xC "$dir"
entry="$dir/src/hooks.server.ts"
if [[ -f "$entry" ]]; then
  grep -q '^export const handle: Handle =' "$entry"
  sed -i 's/^export const handle: Handle =/const application: Handle =/' "$entry"
else
  echo 'const application: ProbeHandle = ({event,resolve}) => resolve(event);' > "$entry"
fi
sed "s/EXPERIMENT/$label/" scripts/experiments/cold-start.ts.txt >> "$entry"
echo "$dir"
