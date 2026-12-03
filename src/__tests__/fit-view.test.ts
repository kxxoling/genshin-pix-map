import { boundsOf, fitView, mapInsets } from '@/render/fit-view'

// A desktop viewport, and the insets that keep its panels clear
const VIEWPORT = { width: 1280, height: 720 }
const INSETS = mapInsets(VIEWPORT)
const TEYVAT = { min: -4, max: 0 }
const WIDE = { min: -6, max: 6 }

describe('fitting a view', () => {
  test('the insets keep clear what the app lays over the map, differently on a small screen', () => {
    expect(INSETS).toEqual({ left: 280, top: 50, right: 200, bottom: 130 })
    expect(mapInsets({ width: 767 })).toEqual({ left: 70, top: 70, right: 80, bottom: 220 })
    expect(mapInsets({ width: 768 })).toEqual(INSETS)
  })

  test('a piece is shown at the zoom where it fits in the room the insets leave', () => {
    // 752 x 492 are left: 1504 wide is two times too large, 400 tall fits with room to spare
    const view = fitView(
      { left: 1000, top: 2000, right: 2504, bottom: 2400 },
      VIEWPORT,
      INSETS,
      WIDE,
    )
    expect(view.zoom).toBe(-1)
    // Taller than wide is the other way round
    const tall = fitView(
      { left: 1000, top: 2000, right: 2600, bottom: 5200 },
      VIEWPORT,
      INSETS,
      WIDE,
    )
    expect(tall.zoom).toBeCloseTo(Math.log2(492 / 3200))
  })

  test('the piece sits in the middle of that room, not of the viewport', () => {
    // The room's middle is at 680, 320 on screen and the viewport's at 640, 360: the camera
    // stands left of and below the piece by the difference, in world units
    const rect = { left: 1000, top: 2000, right: 2504, bottom: 2400 }
    expect(fitView(rect, VIEWPORT, INSETS, WIDE)).toEqual({ x: 1752 - 80, y: 2200 + 80, zoom: -1 })
    // Insets even on every side leave the viewport's own middle
    const even = fitView(rect, VIEWPORT, { left: 100, top: 100, right: 100, bottom: 100 }, WIDE)
    expect(even).toEqual({ x: 1752, y: 2200, zoom: Math.log2(1032 / 1504) })
  })

  test('the zoom stays inside the range of the map', () => {
    const rect = { left: 0, top: 0, right: 10, bottom: 10 }
    // Small enough to be blown up further than Teyvat's tiles go, but not further than this
    expect(fitView(rect, VIEWPORT, INSETS, TEYVAT).zoom).toBe(0)
    expect(fitView(rect, VIEWPORT, INSETS, WIDE).zoom).toBeCloseTo(Math.log2(492 / 10))
    // Larger than the map can pull back for
    const huge = { left: 0, top: 0, right: 1e6, bottom: 1e6 }
    expect(fitView(huge, VIEWPORT, INSETS, TEYVAT).zoom).toBe(-4)
  })

  test('a single point is shown at the closest zoom the map has, in the middle of the room', () => {
    expect(fitView({ left: 5, top: 7, right: 5, bottom: 7 }, VIEWPORT, INSETS, TEYVAT)).toEqual({
      x: 5 + 640 - 680,
      y: 7 + 360 - 320,
      zoom: 0,
    })
  })

  test('a viewport narrower than its insets still gives a view, pulled back as far as it goes', () => {
    const view = fitView(
      { left: 0, top: 0, right: 100, bottom: 100 },
      { width: 100, height: 50 },
      INSETS,
      TEYVAT,
    )
    expect(view.zoom).toBe(-4)
    expect(Number.isFinite(view.x) && Number.isFinite(view.y)).toBe(true)
  })
})

describe('the bounds of points', () => {
  test('span every point', () => {
    expect(
      boundsOf([
        { x: 3, y: 9 },
        { x: -4, y: 2 },
        { x: 5, y: 6 },
      ]),
    ).toEqual({ left: -4, top: 2, right: 5, bottom: 9 })
  })

  test('one point is a rectangle without extent, and none is nothing', () => {
    expect(boundsOf([{ x: 3, y: 9 }])).toEqual({ left: 3, top: 9, right: 3, bottom: 9 })
    expect(boundsOf([])).toBeUndefined()
  })
})
