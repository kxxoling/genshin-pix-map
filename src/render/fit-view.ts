import type { CameraTarget } from './camera'
import type { ViewportSize, WorldRect } from './tile-math'

// The margins a fitted view keeps clear of the edges of the viewport
export type Insets = { left: number; top: number; right: number; bottom: number }

// The width from which the app lays the layer panel and the switcher rail over the map, and
// below it their folded buttons
const DESKTOP_WIDTH = 768

// What the app lays over the map, as the margins a view fitted for the user to look at keeps
// clear: on a desktop screen the layer panel on the left and the switcher rail on the right, on
// a small one their folded buttons; the area pill above and the marker panel below
export function mapInsets(viewport: Pick<ViewportSize, 'width'>): Insets {
  return viewport.width >= DESKTOP_WIDTH
    ? { left: 280, top: 50, right: 200, bottom: 130 }
    : { left: 70, top: 70, right: 80, bottom: 220 }
}

// Room left around the piece, so that a marker on its edge does not touch what the insets keep
// clear
const PADDING = 24

// The view that shows a piece of the world whole: centered in what the insets leave of the
// viewport, which is not the middle of the viewport itself where they differ, at the zoom where
// it just fits in there, inside the map's range of zoom. A piece too large is shown as large as
// the range allows; Teyvat has no tiles beyond zoom 0, so a small one is shown at 0, not larger.
export function fitView(
  rect: WorldRect,
  viewport: ViewportSize,
  insets: Insets,
  zoom: { min: number; max: number },
): CameraTarget {
  const room = {
    width: Math.max(viewport.width - insets.left - insets.right - 2 * PADDING, 1),
    height: Math.max(viewport.height - insets.top - insets.bottom - 2 * PADDING, 1),
  }
  // A piece with no extent in one direction would fit at any zoom: it counts as one pixel
  const fit = Math.log2(
    Math.min(
      room.width / Math.max(rect.right - rect.left, 1),
      room.height / Math.max(rect.bottom - rect.top, 1),
    ),
  )
  const fitted = Math.min(zoom.max, Math.max(zoom.min, fit))
  const scale = 2 ** fitted
  // Where the room's middle lies on screen
  const roomX = insets.left + PADDING + room.width / 2
  const roomY = insets.top + PADDING + room.height / 2
  // The camera looks at the middle of the viewport: it has to stand off the piece by as much as
  // the middle of the room stands off the middle of the viewport
  return {
    x: (rect.left + rect.right) / 2 + (viewport.width / 2 - roomX) / scale,
    y: (rect.top + rect.bottom) / 2 + (viewport.height / 2 - roomY) / scale,
    zoom: fitted,
  }
}

// The smallest rectangle around points; undefined when there is none
export function boundsOf(points: readonly { x: number; y: number }[]): WorldRect | undefined {
  const first = points[0]
  if (!first) return undefined
  const rect: WorldRect = { left: first.x, top: first.y, right: first.x, bottom: first.y }
  for (const point of points) {
    rect.left = Math.min(rect.left, point.x)
    rect.top = Math.min(rect.top, point.y)
    rect.right = Math.max(rect.right, point.x)
    rect.bottom = Math.max(rect.bottom, point.y)
  }
  return rect
}
