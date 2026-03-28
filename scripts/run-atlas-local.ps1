param(
  [switch]$UseDocker,
  [string]$ContainerName = "atlas-local"
)

$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$AtlasRoot = Join-Path $RepoRoot "atlas-reference"
$AtlasEnvPath = Join-Path $AtlasRoot ".env"
$AtlasPort = if ($env:ATLAS_PORT) { $env:ATLAS_PORT } else { "3001" }
$AtlasPublicUrl = if ($env:ATLAS_PUBLIC_URL) { $env:ATLAS_PUBLIC_URL } else { "http://127.0.0.1:$AtlasPort" }
$AtlasRustImage = "rust:1.91-bookworm"
$AtlasTargetDir = Join-Path $AtlasRoot "target\release"
$AtlasServerBinary = Join-Path $AtlasTargetDir "atlas-server"
$AtlasIngestBinary = Join-Path $AtlasTargetDir "atlas-ingest"
$AtlasTileArchive = Join-Path $AtlasRoot "test-data\accra.pmtiles"
$AtlasOsmPath = Join-Path $AtlasRoot "data\osm\ghana-latest.osm.pbf"
$AtlasGeoIndexDir = Join-Path $AtlasRoot "test-data\geocode-index"
$AtlasSearchIndexDir = Join-Path $AtlasRoot "test-data\search-index"
$AtlasLandmarkPath = Join-Path $AtlasRoot "test-data\landmarks.bin"
$AtlasPlacesPath = Join-Path $AtlasRoot "test-data\places.bin"

function Test-Command {
  param([string]$Name)

  return $null -ne (Get-Command $Name -ErrorAction SilentlyContinue)
}

function Invoke-Docker {
  param([string[]]$Arguments)

  & docker @Arguments
  if ($LASTEXITCODE -ne 0) {
    throw "Docker command failed: docker $($Arguments -join ' ')"
  }
}

function Ensure-Directory {
  param([string]$Path)

  if (-not (Test-Path $Path)) {
    New-Item -ItemType Directory -Path $Path | Out-Null
  }
}

if (-not (Test-Path $AtlasRoot)) {
  throw "atlas-reference was not found. Clone Atlas into $AtlasRoot first."
}

$RequiredPaths = @(
  (Join-Path $AtlasRoot "test-data"),
  (Join-Path $AtlasRoot "data\osm"),
  (Join-Path $AtlasRoot "contributions"),
  (Join-Path $AtlasRoot "telemetry")
)

foreach ($Path in $RequiredPaths) {
  Ensure-Directory -Path $Path
}

$EnvContent = @"
ATLAS_PORT=$AtlasPort
ATLAS_PUBLIC_URL=$AtlasPublicUrl
ATLAS_TILE_SOURCE=local
ATLAS_TILE_DIR=./test-data
ATLAS_GEOCODE_INDEX_DIR=./test-data/geocode-index
ATLAS_LANDMARK_PATH=./test-data/landmarks.bin
ATLAS_PLACES_PATH=./test-data/places.bin
ATLAS_SEARCH_INDEX_DIR=./test-data/search-index
ATLAS_ROUTE_DIR=./test-data
ATLAS_OSM_DIR=./data/osm
ATLAS_CONTRIBUTIONS_DIR=./contributions
ATLAS_TELEMETRY_DIR=./telemetry
ATLAS_SPEED_DATA_PATH=./test-data/speed_data.bin
ATLAS_AUTH_ENABLED=false
"@

Set-Content -Path $AtlasEnvPath -Value $EnvContent

$HasCargo = Test-Command -Name "cargo"
$HasDocker = Test-Command -Name "docker"
$ShouldUseDocker = $UseDocker -or -not $HasCargo

if (-not $ShouldUseDocker) {
  Push-Location $AtlasRoot
  try {
    cargo run --release -p atlas-server
  }
  finally {
    Pop-Location
  }

  exit 0
}

if (-not $HasDocker) {
  throw "Rust is not available locally and Docker was not found. Install Rust or Docker Desktop first."
}

if (-not (Test-Path $AtlasTileArchive)) {
  throw "Missing $AtlasTileArchive. Create a PMTiles extract for Accra before starting Atlas."
}

if (-not (Test-Path $AtlasOsmPath)) {
  throw "Missing $AtlasOsmPath. Download the Ghana OSM PBF before starting Atlas."
}

$DockerWorkspace = "$($AtlasRoot -replace '\\', '/')"
$BuildCommand = "apt-get update && apt-get install -y protobuf-compiler pkg-config libssl-dev && /usr/local/cargo/bin/cargo build --release -p atlas-server -p atlas-ingest"

if (-not (Test-Path $AtlasServerBinary) -or -not (Test-Path $AtlasIngestBinary)) {
  Write-Host "Building Atlas in Docker..."
  Invoke-Docker -Arguments @(
    "run", "--rm",
    "-v", "${DockerWorkspace}:/work",
    "-w", "/work",
    $AtlasRustImage,
    "bash", "-c",
    $BuildCommand
  )
}

$HasAtlasData = (Test-Path $AtlasGeoIndexDir) -and
  (Test-Path $AtlasSearchIndexDir) -and
  (Test-Path $AtlasLandmarkPath) -and
  (Test-Path $AtlasPlacesPath)

if (-not $HasAtlasData) {
  Write-Host "Generating Atlas geocode and search data..."
  Invoke-Docker -Arguments @(
    "run", "--rm",
    "-v", "${DockerWorkspace}:/work",
    "-w", "/work",
    $AtlasRustImage,
    "bash", "-c",
    "./target/release/atlas-ingest --osm-dir ./data/osm --output-dir ./test-data"
  )

  Invoke-Docker -Arguments @(
    "run", "--rm",
    "-v", "${DockerWorkspace}:/work",
    "-w", "/work",
    $AtlasRustImage,
    "bash", "-c",
    "./target/release/atlas-ingest --osm-dir ./data/osm --output-dir ./test-data --build-search-index"
  )
}

$ExistingContainer = docker ps -a --filter "name=^/$ContainerName$" --format "{{.Names}}"
if ($LASTEXITCODE -ne 0) {
  throw "Unable to inspect existing Docker containers."
}

if ($ExistingContainer) {
  Write-Host "Removing existing container $ContainerName..."
  Invoke-Docker -Arguments @("rm", "-f", $ContainerName)
}

Write-Host "Starting Atlas in Docker on port $AtlasPort..."
Invoke-Docker -Arguments @(
  "run", "-d",
  "--name", $ContainerName,
  "-p", "${AtlasPort}:3001",
  "-v", "${DockerWorkspace}:/work",
  "-w", "/work",
  $AtlasRustImage,
  "bash", "-c",
  "ATLAS_PORT=3001 ATLAS_PUBLIC_URL=$AtlasPublicUrl ./target/release/atlas-server"
)

Write-Host "Atlas is starting in Docker."
Write-Host "Container: $ContainerName"
Write-Host "URL: $AtlasPublicUrl"
Write-Host "Use 'docker logs $ContainerName --tail 100' to watch startup logs."
