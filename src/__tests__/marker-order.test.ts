import { compareMarkers } from '@/render/marker-order'
import { buildMarker } from './factories'

describe('deterministic marker ordering (stacking)', () => {
  test('kind first, then id', () => {
    const a = buildMarker({ id: 'b', kind: 1 })
    const b = buildMarker({ id: 'a', kind: 1 })
    const c = buildMarker({ id: 'z', kind: 0 })
    const sorted = [a, b, c].sort(compareMarkers)
    expect(sorted).toEqual([c, b, a])
  })

  test('viewport-independent: any subset keeps the full-order relative sequence', () => {
    const all = [
      buildMarker({ id: 'ky-3', kind: 2 }),
      buildMarker({ id: 'ky-1', kind: 1 }),
      buildMarker({ id: 'ky-2', kind: 1, x: 5, y: 5 }),
      buildMarker({ id: 'off-9', kind: 0, x: 9, y: 9 }),
      buildMarker({ id: 'off-4', kind: 2, x: 1, y: 1 }),
    ]
    const full = [...all].sort(compareMarkers)
    // after panning only a subset remains; relative order is unchanged
    const subset = [all[2], all[0], all[4]].sort(compareMarkers)
    const subsetInFull = full.filter((m) => subset.includes(m))
    expect(subset).toEqual(subsetInFull)
  })
})
