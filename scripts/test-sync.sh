#!/usr/bin/env bash
# Exercise the exact workflow run block against two disposable local repositories.
set -euo pipefail
work=$(mktemp -d)
export GIT_ALLOW_PROTOCOL=file
export GIT_AUTHOR_NAME=fixture GIT_AUTHOR_EMAIL=fixture@example.invalid
export GIT_COMMITTER_NAME=$GIT_AUTHOR_NAME GIT_COMMITTER_EMAIL=$GIT_AUTHOR_EMAIL
sed -n '/^        run: |$/,$ { /^        run: |$/d; s/^          //p; }' ops/sync-next.yml > "$work/run"
cd "$work"
git init -q -b next upstream
git init -q -b main copy
git init -q --bare remote
cd upstream
echo base > settings
git add settings
git commit -qm baseline
git rev-parse HEAD > ../copy/.songlist-upstream
cd ../copy
git config url."file://$work/upstream".insteadOf https://github.com/vtbs-infra/songlist-qk.git
git remote add origin "$work/remote"
echo local > settings
git add settings .songlist-upstream
git commit -qm customize
git push -q origin main
before=$(git rev-parse HEAD)
bash ../run | grep 'Already current'
cd ../upstream
echo conflicting > settings
git commit -qam 'change same line'
cd ../copy
if bash ../run > ../result 2>&1; then exit 1; fi
grep 'Local changes conflict. No commit pushed.' ../result
test "$(git rev-parse HEAD)" = "$before"
test "$(git --git-dir=../remote rev-parse refs/heads/main)" = "$before"
echo 'PASS no-op and conflict stop, remote unchanged'
