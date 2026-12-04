import { findRegionPreset, REGION_PRESETS } from '@/data/map-presets'
import { gameToPixel, tileGridSize } from '@/render/official-tiles'
import { buildMeta } from './factories'

// Every region must land on the Teyvat canvas and at a zoom its pyramid supports
const meta = buildMeta()

describe('region presets', () => {
  test('ids are unique', () => {
    const ids = REGION_PRESETS.map((r) => r.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  test('every center lies inside the Teyvat map', () => {
    const { cols, rows } = tileGridSize(meta, 0)
    for (const region of REGION_PRESETS) {
      const p = gameToPixel(meta, region.center[0], region.center[1])
      expect(p.x).toBeGreaterThanOrEqual(0)
      expect(p.x).toBeLessThanOrEqual(cols * 256)
      expect(p.y).toBeGreaterThanOrEqual(0)
      expect(p.y).toBeLessThanOrEqual(rows * 256)
    }
  })

  test('every zoom is within the Teyvat pyramid range', () => {
    for (const region of REGION_PRESETS) {
      expect(region.zoom).toBeGreaterThanOrEqual(meta.minZoom)
      expect(region.zoom).toBeLessThanOrEqual(meta.maxZoom)
    }
  })

  test('regions do not share a center', () => {
    const centers = REGION_PRESETS.map((r) => r.center.join(','))
    expect(new Set(centers).size).toBe(centers.length)
  })

  test('findRegionPreset looks up by id and misses unknown ids', () => {
    expect(findRegionPreset('liyue')?.name).toBe('Liyue')
    expect(findRegionPreset('atlantis')).toBeUndefined()
  })
})
