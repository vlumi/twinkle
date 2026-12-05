#!/usr/bin/env bash
# Build and publish a release under the web root, then point `current` at it.
#
#   ./deploy.sh                 # pull, build, publish to $WEBROOT/releases/<sha>
#   ./deploy.sh --no-pull       # build the working tree as-is
#   WEBROOT=/path ./deploy.sh   # override the web root
#
# The web root must be writable by the deploying user; it is asked on first run and
# saved to .deploy.local (git-ignored). nginx serves $WEBROOT/current.
set -euo pipefail

cd "$(dirname "$0")"

config=.deploy.local
if [[ -z "${WEBROOT:-}" && -f "$config" ]]; then
  # shellcheck source=/dev/null
  source "$config"
fi
if [[ -z "${WEBROOT:-}" ]]; then
  if [[ ! -t 0 ]]; then
    echo "WEBROOT not set and $config missing; run interactively once or set WEBROOT" >&2
    exit 1
  fi
  read -r -p "Web root [/var/www/twinkle]: " answer
  WEBROOT=${answer:-/var/www/twinkle}
  printf 'WEBROOT=%q\n' "$WEBROOT" > "$config"
  echo "Saved to $config"
fi

if [[ "${1:-}" != "--no-pull" ]]; then
  git pull --ff-only
fi

npm ci --no-audit --no-fund
npm run build

release="$WEBROOT/releases/$(git rev-parse --short HEAD)"
rm -rf "$release"
mkdir -p "$WEBROOT/releases"
cp -R dist "$release"
ln -sfn "releases/$(basename "$release")" "$WEBROOT/current"
ls -1dt "$WEBROOT"/releases/* | tail -n +4 | xargs -r rm -rf

echo "Published $(basename "$release") to $WEBROOT/current"
