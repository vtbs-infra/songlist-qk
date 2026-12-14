#!/usr/bin/env bash
# Build an isolated, local-only upgrade fixture. No remote is added or contacted.
set -euo pipefail
upstream=${1:-}
if [[ ! "$upstream" =~ ^[A-Za-z0-9-]+/[A-Za-z0-9_-]+$ || "${upstream,,}" == vtbs-infra/songlist-qk ]]; then
  echo 'Provide the owner/name of an isolated public test source, never the production source.' >&2
  exit 2
fi
dir=$(mktemp -d)
git archive HEAD | tar -xC "$dir"
cd "$dir"
git init -q -b main
git config user.name 'Songlist rehearsal'
git config user.email 'local@example.invalid'
sed -i "s@vtbs-infra/songlist-qk@$upstream@g" .github/workflows/sync.yml ops/update.yml src/lib/domain/releases.ts scripts/test-sync.sh
set_version() {
  node --input-type=module - "$1" <<'JS'
import {readFileSync,writeFileSync} from 'node:fs';
for(const file of ['package.json','package-lock.json']){
  const data=JSON.parse(readFileSync(file,'utf8'));
  data.version=process.argv[2];
  if(data.packages) data.packages[''].version=data.version;
  writeFileSync(file,JSON.stringify(data,null,2)+'\n');
}
JS
}
set_version 1.0.0
full=$(git -C "$OLDPWD" rev-parse HEAD)
# Materialize the previous schema from this branch in a disposable checkout only.
node --input-type=module <<'JS'
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
const file='migrations/meta/_journal.json';
const journal=JSON.parse(readFileSync(file,'utf8'));
if(journal.entries.length!==6 || journal.entries[5].tag!=='0005_index_linked_requests'){
  throw Error('Use this fixture only with the M1 migration set');
}
const step=journal.entries.pop();
unlinkSync('migrations/'+step.tag+'.sql');
unlinkSync('migrations/meta/0005_snapshot.json');
writeFileSync(file,JSON.stringify(journal,null,2));
JS
sed -i "/index('requests_song').on(t.songId),/d" src/lib/server/db/schema.ts
sed -i '/^\/\/ Exercise a real upgrade where the credential/,$d' scripts/smoke.mjs
git add -A
git commit -qm 'Rehearsal initial install with schema v5'
git tag v1.0.0
git -C "$OLDPWD" archive "$full" migrations src/lib/server/db/schema.ts scripts/smoke.mjs | tar -xC "$dir"
set_version 1.0.1
git add -A
git commit -qm 'Rehearsal login migration to schema v6'
git tag v1.0.1
echo "$dir"
