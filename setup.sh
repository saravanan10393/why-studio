#!/bin/sh
# Gets everything ready to run Why Studio: the renderer, the app, ffmpeg, and a check
# of what the app will write and draw with. Safe to run again.
set -e
cd "$(dirname "$0")"
RENDERER="${OPENUI_RENDERER_DIR:-../openui-renderer-rs}"

step() { printf '\n\033[1m%s\033[0m\n' "$1"; }
need() { command -v "$1" >/dev/null 2>&1 || { echo "Missing: $1. $2"; exit 1; }; }

[ "$(uname)" = "Darwin" ] || { echo "Why Studio needs a Mac: the renderer draws with Metal."; exit 1; }
need node "Install Node 22 or newer: https://nodejs.org"
need cargo "Install Rust: https://rustup.rs"
node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' || { echo "Node 22 or newer is needed (this is $(node -v))."; exit 1; }

step "1/4 The renderer"
[ -d "$RENDERER" ] || git clone https://github.com/saravanan10393/openui-renderer-rs "$RENDERER"
cargo build --release --manifest-path "$RENDERER/Cargo.toml"

step "2/4 The app"
npm --prefix app/director install --no-fund --no-audit
npm --prefix app/studio install --no-fund --no-audit

step "3/4 The studio's page"
npm --prefix app/studio run build

step "4/4 Checking this machine"
if node app/director/setup.mjs; then
  printf '\nReady. Start it with:  npm start\n'
else
  printf '\nAlmost: fix what is marked above, then run:  npm start\n'
fi
