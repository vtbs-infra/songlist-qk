#!/usr/bin/env bash
# The workflow run block executes unmodified with file-only Git transports.
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
export GIT_ALLOW_PROTOCOL=file DESTINATION=main
export GIT_AUTHOR_NAME=fixture GIT_AUTHOR_EMAIL=fixture@example.invalid
export GIT_COMMITTER_NAME=$GIT_AUTHOR_NAME GIT_COMMITTER_EMAIL=$GIT_AUTHOR_EMAIL
workflow=.github/workflows/sync.yml
caller=.github/workflows/update.yml
if ! grep -qs '^  workflow_call:' "$workflow"; then
  if [[ -n "${GITHUB_ACTIONS:-}" && "${GITHUB_REPOSITORY:-}" = vtbs-infra/songlist-qk ]]; then
    echo 'Missing reusable synchronization workflow' >&2
    exit 1
  fi
  echo 'SKIP upstream workflow tests in deployment copy'
  exit 0
fi
grep -Fxq '    uses: vtbs-infra/songlist-qk/.github/workflows/sync.yml@main' ops/update.yml
cp ops/update.yml "$work/caller"
sed -n '/^        run: |$/,$ { /^        run: |$/d; s/^          //p; }' "$workflow" > "$work/run"
test -s "$work/run"
mkdir -p "$work/upstream/.github/workflows"
cp "$workflow" "$work/upstream/$workflow"
cd "$work"
git init -q -b next upstream
git init -q -b main copy
git init -q --bare remote
cd upstream
cat > package.json <<'JSON'
{
  "name": "songlist-qk",
  "private": true,
  "version": "1.0.0"
}
JSON
echo base > settings
echo 'vendor' > .github/workflows/ci.yml
git add .
git commit -qm baseline
git tag v1.0.0
git archive HEAD -- . ':(exclude).github' | tar -xC ../copy
cd ../copy
git config url."file://$work/upstream".insteadOf https://github.com/vtbs-infra/songlist-qk.git
git remote add origin "$work/remote"
echo local > settings
# The deploy button renamed the package and omitted both workflows.
sed -i 's/"songlist-qk"/"custom-site"/' package.json
mkdir -p .github/workflows
cp ../caller "$caller"
git add .
git commit -qm customize
git push -q origin main
bash ../run
grep -q v1.0.0 .songlist-upstream
grep -q "$(git -C ../upstream rev-parse HEAD)" .songlist-upstream
bash ../run | grep 'Already current'
test ! -e .github/workflows/ci.yml
echo local > .github/workflows/ci.yml
git add .github/workflows/ci.yml
git commit -qm 'Add a local CI workflow'
git push -q origin main
cd ../upstream
sed -i 's/1\.0\.0/1.1.0/' package.json
echo app > schema
echo new-ci > .github/workflows/ci.yml
echo upstream-only > .github/workflows/extra.yml
echo '# New upstream implementation' >> "$workflow"
git add .
git commit -qm update
git tag -a v1.1.0 -m stable
git tag v1.9.0-rc.1
cd ../copy
bash ../run
grep -q v1.1.0 .songlist-upstream
grep -q "$(git -C ../upstream rev-parse HEAD)" .songlist-upstream
test "$(cat settings)" = local
test "$(cat .github/workflows/ci.yml)" = local
test ! -e .github/workflows/extra.yml
test ! -e "$workflow"
cmp ../caller "$caller"
test "$(node -p "require('./package.json').name")" = custom-site
test "$(cat schema)" = app
before=$(git rev-parse HEAD)
reject() {
  if bash ../run > ../result 2>&1; then exit 1; fi
  grep -q "$1" ../result || { cat ../result; exit 1; }
  test "$(git rev-parse HEAD)" = "$before"
  test "$(git --git-dir=../remote rev-parse refs/heads/main)" = "$before"
}
cp .songlist-upstream ../baseline
sed -i 's/"commit":"[^"]*"/"commit":"bad"/' .songlist-upstream
reject 'Release baseline changed'
cp ../baseline .songlist-upstream
echo conflicting > ../upstream/settings
git -C ../upstream commit -qam conflict
git -C ../upstream tag v1.3.0
reject 'Local changes conflict'
echo 'PASS bootstrap, no-op, annotated release, local settings, caller isolation, upstream workflow changes, baseline and conflict checks'
