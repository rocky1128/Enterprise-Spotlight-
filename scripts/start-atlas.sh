#!/usr/bin/env bash
# Start the Atlas maps server
# Run this before starting the Komis app for full map support

ATLAS_DIR="/c/Users/ishma/Desktop/atlas"

if [ ! -d "$ATLAS_DIR" ]; then
  echo "Atlas not set up yet. Run: bash scripts/setup-atlas.sh"
  exit 1
fi

cd "$ATLAS_DIR"
source "$HOME/.cargo/env" 2>/dev/null || export PATH="$HOME/.cargo/bin:$PATH"

echo "Starting Atlas server on http://localhost:3001 ..."
echo "Press Ctrl+C to stop"
echo ""

ATLAS_TILE_DIR="$ATLAS_DIR/test-data" \
ATLAS_OSM_DIR="$ATLAS_DIR/data/osm" \
ATLAS_PORT=3001 \
ATLAS_AUTH_ENABLED=false \
cargo run --release -p atlas-server
