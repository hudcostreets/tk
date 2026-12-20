#!/usr/bin/env bash
#
# Pack every built package into `<out-dir>/js/packages/<package>/`: the contents of the `dist` branch, which consumers pin
# by SHA. Dependencies between packages here become refs to that branch, since these packages aren't on npm.
#
# Usage: stage-dist.sh <owner/repo> <out-dir>

set -euo pipefail

if [ $# -ne 2 ]; then
  echo "Usage: $0 <owner/repo> <out-dir>" >&2
  exit 1
fi
repo=$1
mkdir -p "$2"
out=$(cd "$2" && pwd)
cd "$(dirname "$0")/.."

for dir in packages/*/; do
  pkg=$(basename "$dir")
  dst="$out/js/packages/$pkg"
  tmp=$(mktemp -d)
  # `pnpm pack` applies `files`, as publishing to npm would
  (cd "$dir" && pnpm pack --pack-destination "$tmp" > /dev/null)
  mkdir -p "$dst"
  tar -xzf "$tmp"/*.tgz -C "$dst" --strip-components=1
  rm -r "$tmp"
  cp ../LICENSE "$dst/"

  jq --arg base "https://github.com/$repo#dist&path:/js/packages/" --slurpfile src "$dir/package.json" '
    reduce (($src[0].dependencies // {}) | to_entries[] | select(.value | startswith("workspace:")) | .key) as $dep
      (.; .dependencies[$dep] = $base + $dep)
  ' "$dst/package.json" > "$dst/package.json.tmp"
  mv "$dst/package.json.tmp" "$dst/package.json"
  echo "$pkg" >&2
done

jq -n --arg url "git+https://github.com/$repo.git" '{
  name: "tk-dist",
  private: true,
  description: "Built packages, under js/packages/. Pin one by SHA: see the README on main.",
  repository: { type: "git", url: $url },
}' > "$out/package.json"
