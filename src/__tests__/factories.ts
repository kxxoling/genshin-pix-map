import type { OfficialMeta } from '@/render/official-tiles'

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
