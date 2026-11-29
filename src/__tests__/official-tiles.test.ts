import { gameToPixel, officialTileUrl, tileGridSize, zoomSuffix } from '@/render/official-tiles'
import { buildMeta } from './factories'

describe('official tile scheme', () => {
  test('zoomSuffix: N for negative zoom, P for non-negative', () => {
    expect(zoomSuffix(-4)).toBe('N4')
    expect(zoomSuffix(-1)).toBe('N1')
    expect(zoomSuffix(0)).toBe('P0')
  })

  test('officialTileUrl template substitution', () => {
    const meta = buildMeta({
      tileUrlTemplate: 'https://cdn.example/{mapId}/{mapVersion}/{x}_{y}_{suffix}.webp',
    })
    expect(officialTileUrl(meta, 23, 8, -2)).toBe(
      'https://cdn.example/2/bd70cde160dbd523926208d9fa8961a1/23_8_N2.webp',
    )
  })

  test('gameToPixel: game coords + origin', () => {
    const p = gameToPixel(buildMeta(), -24207, -16411)
    expect(p.x).toBeCloseTo(0, 6)
    expect(p.y).toBeCloseTo(0, 6)
  })

  test('tileGridSize halves per level (Teyvat: P0=144x128, N4=9x8)', () => {
    const meta = buildMeta()
    expect(tileGridSize(meta, 0)).toEqual({ cols: 144, rows: 128 })
    expect(tileGridSize(meta, -2)).toEqual({ cols: 36, rows: 32 })
    expect(tileGridSize(meta, -4)).toEqual({ cols: 9, rows: 8 })
  })
})
