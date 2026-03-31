#!/usr/bin/env bash
# ============================================================================
# Atlas Maps Setup Script for Komis Kenkey
# Sets up a local Atlas server with Ghana map data
# ============================================================================

set -e

ATLAS_DIR="/c/Users/ishma/Desktop/atlas"
DATA_DIR="$ATLAS_DIR/data/osm"
TILE_DIR="$ATLAS_DIR/test-data"

echo ""
echo "============================================"
echo "  Atlas Maps Setup for Komis Kenkey"
echo "============================================"
echo ""

# --------------------------------------------------
# Step 1: Check Rust
# --------------------------------------------------
if ! command -v cargo &> /dev/null; then
  echo "[1/6] Rust not found. Installing Rust..."
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
  source "$HOME/.cargo/env" 2>/dev/null || export PATH="$HOME/.cargo/bin:$PATH"
  echo "  ✓ Rust installed"
else
  echo "[1/6] Rust already installed: $(cargo --version)"
fi

# --------------------------------------------------
# Step 2: Clone Atlas
# --------------------------------------------------
if [ -d "$ATLAS_DIR/.git" ]; then
  echo "[2/6] Atlas repo already cloned at $ATLAS_DIR"
  cd "$ATLAS_DIR"
  git pull --ff-only 2>/dev/null || true
else
  echo "[2/6] Cloning Atlas repository..."
  git clone https://github.com/Augani/atlas.git "$ATLAS_DIR"
  cd "$ATLAS_DIR"
  echo "  ✓ Cloned to $ATLAS_DIR"
fi

# --------------------------------------------------
# Step 3: Build Atlas
# --------------------------------------------------
echo "[3/6] Building Atlas server and ingest tools (this takes a few minutes)..."
source "$HOME/.cargo/env" 2>/dev/null || export PATH="$HOME/.cargo/bin:$PATH"
cargo build --release -p atlas-server -p atlas-ingest
echo "  ✓ Build complete"

# --------------------------------------------------
# Step 4: Download Ghana OSM data
# --------------------------------------------------
mkdir -p "$DATA_DIR" "$TILE_DIR"

if [ -f "$DATA_DIR/ghana-latest.osm.pbf" ]; then
  echo "[4/6] Ghana OSM data already downloaded"
else
  echo "[4/6] Downloading Ghana OpenStreetMap data (~120MB)..."
  curl -L -o "$DATA_DIR/ghana-latest.osm.pbf" \
    "https://download.geofabrik.de/africa/ghana-latest.osm.pbf"
  echo "  ✓ Ghana OSM data downloaded"
fi

# --------------------------------------------------
# Step 5: Download Accra PMTiles
# --------------------------------------------------
if [ -f "$TILE_DIR/accra.pmtiles" ]; then
  echo "[5/6] Accra tiles already downloaded"
else
  echo "[5/6] Downloading Accra map tiles..."
  # Check if pmtiles is available for extraction
  if command -v pmtiles &> /dev/null; then
    curl -L -o "/tmp/world.pmtiles" "https://build.protomaps.com/20250315.pmtiles"
    pmtiles extract "/tmp/world.pmtiles" "$TILE_DIR/accra.pmtiles" \
      --bbox="-0.30,5.50,-0.10,5.70" --maxzoom=14
    rm -f "/tmp/world.pmtiles"
  else
    echo "  pmtiles CLI not found. Installing via npm..."
    npm install -g pmtiles
    # Try with the full world file - extract just Accra bbox
    echo "  Downloading world tiles and extracting Accra region..."
    echo "  (This may take a while on first run)"
    curl -L -o "/tmp/world.pmtiles" "https://build.protomaps.com/20250315.pmtiles"
    npx pmtiles extract "/tmp/world.pmtiles" "$TILE_DIR/accra.pmtiles" \
      --bbox="-0.30,5.50,-0.10,5.70" --maxzoom=14
    rm -f "/tmp/world.pmtiles"
  fi
  echo "  ✓ Accra tiles ready"
fi

# --------------------------------------------------
# Step 6: Build search index
# --------------------------------------------------
echo "[6/6] Building geocoding search index..."
cargo run --release -p atlas-ingest -- \
  --osm-dir "$DATA_DIR" \
  --output-dir "$TILE_DIR"
cargo run --release -p atlas-ingest -- \
  --osm-dir "$DATA_DIR" \
  --output-dir "$TILE_DIR" \
  --build-search-index
echo "  ✓ Search index built"

echo ""
echo "============================================"
echo "  Atlas setup complete!"
echo "============================================"
echo ""
echo "To start Atlas server:"
echo "  cd $ATLAS_DIR"
echo "  cargo run --release -p atlas-server"
echo ""
echo "Atlas will be available at http://localhost:3001"
echo ""
echo "Your Komis app is already configured to use it."
echo "============================================"
