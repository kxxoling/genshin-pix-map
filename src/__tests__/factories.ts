import type { OfficialPoint } from '@/data/official-data'
import type { OfficialMeta } from '@/render/official-tiles'
import type { MapMarker, TileGeom } from '@/render/types'

// Test data factories: build only the fields an assertion cares about, the rest get defaults.

type MetaOverrides = Partial<OfficialMeta>

// Defaults shaped like a real snapshot meta.json (Teyvat v7.2.x)
export function buildMeta(overrides: MetaOverrides = {}): OfficialMeta {
  return {
    mapId: 2,
    mapVersion: 'bd70cde160dbd523926208d9fa8961a1',
    gameVersion: '7.2.0',
    origin: [24207, 16411],
    totalSize: [36864, 32768],
    minZoom: -4,
    maxZoom: 0,
    tileUrlTemplate: 'tiles/{x}_{y}_{suffix}.webp',
    ...overrides,
  }
}

type PointOverrides = Partial<OfficialPoint>

// Defaults to a teleport waypoint (传送锚点, label 3) at the game origin, above ground
export function buildPoint(overrides: PointOverrides = {}): OfficialPoint {
  return { id: 1, labelId: 3, x: 0, y: 0, ...overrides }
}

type MarkerOverrides = Partial<MapMarker>

// Defaults to a marker at the world origin, above ground
export function buildMarker(overrides: MarkerOverrides = {}): MapMarker {
  return { id: 'off-1', kind: 0, x: 0, y: 0, underground: false, ...overrides }
}

type TileGeomOptions = {
  // Tile grid at zoom 0; each level up doubles it
  cols?: number
  rows?: number
  tileSize?: number
  minZoom?: number
  maxZoom?: number
}

// A square tile pyramid: cols x rows tiles at zoom 0
export function buildTileGeom(options: TileGeomOptions = {}): TileGeom {
  const { cols = 4, rows = 4, tileSize = 256, minZoom = 0, maxZoom = 3 } = options
  return {
    id: 'test-tiles',
    tileSize,
    minZoom,
    maxZoom,
    matrixRange(z) {
      const s = 2 ** z
      return { minX: 0, minY: 0, maxX: cols * s - 1, maxY: rows * s - 1 }
    },
  }
}
