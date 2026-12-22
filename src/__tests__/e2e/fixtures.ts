import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test as base, expect, type Page } from '@playwright/test'
import { buildFloorSets, type Floor, type FloorGroupDef } from '../../data/floors'
import { mapDisplayName } from '../../data/map-names'
import { boundsOf, fitView, mapInsets } from '../../render/fit-view'
import { homeView, tileGridSize } from '../../render/official-tiles'

// Shared E2E fixtures: import test/expect from here, never from @playwright/test directly

// CI checks out the committed snapshot pointer, which can lack a file the working tree already
// holds: floors.json was such a file. E2E_WITHOUT_FLOORS=1 runs the suite against a snapshot
// like that, without touching the submodule: the app gets what a dev server answers for a file
// the snapshot lacks (the page itself, not JSON) for every floors.json, and the helpers below
// read no floor definitions.
const WITHOUT_FLOORS = process.env.E2E_WITHOUT_FLOORS === '1'

export const test = base.extend({
  page: async ({ page }, use) => {
    if (WITHOUT_FLOORS) {
      // A test's own route is registered later and so answers first
      await page.route('**/floors.json', (route) =>
        route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>x</title>' }),
      )
    }
    await use(page)
  },
})
export { expect }

// Perf sampling contract: perf.spec parks its promise on window.__perfDone
declare global {
  interface Window {
    __perfDone?: Promise<{ frames: number; ms: number }>
  }
}

// HUD text for the marker total (dev-only HUD). The lookahead stops a total from matching a
// longer one that starts with the same digits (824 must not match 8240).
export const markerTotal = (total: number) => new RegExp(`markers \\d+ / ${total}(?!\\d)`)

// ---- Snapshot-derived expectations (auto-follow snapshot updates) ----

const SNAPSHOT_ROOT = resolve(import.meta.dirname, '../../../public/map-data/data')

type SnapshotLabel = { id: number; name: string; children?: SnapshotLabel[] }
export type SnapshotPoint = {
  id: number
  labelId: number
  x: number
  y: number
  z?: number
  iconSign?: number
  groupId?: number
  floorId?: number
}
type SnapshotMap = { id: number; slug: string; name: string }
type SnapshotMeta = {
  origin: [number, number]
  totalSize: [number, number]
  minZoom: number
  maxZoom: number
}

// The snapshot does not change during a run: parse each file once
const files = new Map<string, unknown>()
function loadJson<T>(relative: string): T {
  let parsed = files.get(relative) as T | undefined
  if (!parsed) {
    parsed = JSON.parse(readFileSync(resolve(SNAPSHOT_ROOT, relative), 'utf8')) as T
    files.set(relative, parsed)
  }
  return parsed
}

// The label tree is identical in every map directory
function loadLabels(): SnapshotLabel[] {
  return loadJson<SnapshotLabel[]>('teyvat/labels.json')
}

function loadPoints(slug: string): SnapshotPoint[] {
  return loadJson<SnapshotPoint[]>(`${slug}/points.json`)
}

function loadMeta(slug: string): SnapshotMeta {
  return loadJson<SnapshotMeta>(`${slug}/meta.json`)
}

export function loadMaps(): SnapshotMap[] {
  return loadJson<SnapshotMap[]>('maps.json')
}

// The name the switcher rail shows for a map: the app's display name, not the snapshot's
export function mapName(slug: string): string {
  const map = loadMaps().find((m) => m.slug === slug)
  if (!map) throw new Error(`no map named "${slug}" in the snapshot`)
  return mapDisplayName(map)
}

// ---- Driving the switcher rail ----

const TEYVAT = 'teyvat'

const rail = (page: Page) => page.getByRole('navigation', { name: 'Map switcher' })

// The maps the rail lists: every one but Teyvat, whose regions stand in for it
export function listedMaps(): SnapshotMap[] {
  return loadMaps().filter((m) => m.slug !== TEYVAT)
}

// Opens a map from the rail. Teyvat has no row of its own, so one of its regions stands in for it.
export async function openMap(page: Page, slug: string): Promise<void> {
  if (slug === TEYVAT) {
    await rail(page).getByRole('button', { name: 'Mondstadt', exact: true }).click()
    await expectActiveMap(page, slug)
    return
  }
  const row = rail(page).getByRole('button', { name: mapName(slug), exact: true })
  await row.click()
  await expect(row).toHaveAttribute('aria-current', 'true')
}

// Which map is on screen is persisted, so read it back: the rail has no row to show it for Teyvat
export function expectActiveMap(page: Page, slug: string): Promise<void> {
  return expect
    .poll(() =>
      page.evaluate(() => {
        const stored = JSON.parse(localStorage.getItem('genshin-map-ui') ?? '{}') as {
          state?: { activeMapSlug?: string }
        }
        return stored.state?.activeMapSlug
      }),
    )
    .toBe(slug)
}

// ---- Markers ----

// The points a map opens with: every level of the first label group, as in the app
export function defaultSelectionPoints(slug = TEYVAT): SnapshotPoint[] {
  const first = loadLabels().find((l) => (l.children ?? []).length > 0)
  const ids = new Set(first?.children?.map((c) => c.id) ?? [])
  return loadPoints(slug).filter((p) => ids.has(p.labelId))
}

export function expectedDefaultMarkerCount(slug = TEYVAT): number {
  return defaultSelectionPoints(slug).length
}

// The points of a label on a map (leaf names are globally unique)
export function pointsOfLabel(slug: string, labelName: string): SnapshotPoint[] {
  const leaf = loadLabels()
    .flatMap((top) => top.children ?? [])
    .find((c) => c.name === labelName)
  if (!leaf) return []
  return loadPoints(slug).filter((p) => p.labelId === leaf.id)
}

// Point count on Teyvat for a label name
export function labelPointCount(labelName: string): number {
  return pointsOfLabel(TEYVAT, labelName).length
}

export type Viewport = { width: number; height: number }

// Where a point lies on screen right after its map opens, going through the app's own homeView
export function homeScreenPosition(
  slug: string,
  point: { x: number; y: number },
  viewport: Viewport,
): { x: number; y: number } {
  const meta = loadMeta(slug)
  const view = homeView(meta, viewport)
  const scale = 2 ** view.zoom
  return {
    x: (point.x + meta.origin[0] - view.x) * scale + viewport.width / 2,
    y: (point.y + meta.origin[1] - view.y) * scale + viewport.height / 2,
  }
}

// Clear of what the app lays over the map: the layer panel on the left and the rail on the right
// on a desktop screen, their folded buttons on a small one, the area pill along the top, and the
// marker panel at the bottom
function isTappable(at: { x: number; y: number }, viewport: Viewport): boolean {
  const desktop = viewport.width >= 768
  return (
    at.x > (desktop ? 280 : 70) &&
    at.x < viewport.width - (desktop ? 200 : 80) &&
    at.y > (desktop ? 50 : 70) &&
    at.y < viewport.height - 130
  )
}

// Two markers closer than this (world px) overlap on screen at any zoom, and a tap cannot tell
// them apart
const MIN_MARKER_GAP = 40

// The first of the given markers that meets a condition and can be tapped at once: on screen,
// clear of what the app lays over the map, and standing apart from every other marker that is
// visible (those in `among`, and the `apartFrom` ones)
export function findTappableMarker(
  slug: string,
  meets: (point: SnapshotPoint) => boolean,
  viewport: Viewport,
  among: SnapshotPoint[] = defaultSelectionPoints(slug),
  apartFrom: SnapshotPoint[] = [],
): SnapshotPoint {
  const visible = [...among, ...apartFrom]
  const standsApart = (point: SnapshotPoint) =>
    visible.every(
      (other) =>
        other === point || Math.hypot(other.x - point.x, other.y - point.y) > MIN_MARKER_GAP,
    )
  const point = among.find(
    (p) =>
      meets(p) && standsApart(p) && isTappable(homeScreenPosition(slug, p, viewport), viewport),
  )
  if (!point) {
    throw new Error(`no tappable marker on "${slug}" meets the condition`)
  }
  return point
}

// The leaf types that are teleport points (传送点): tapping one switches the area on view
export function teleportLabelIds(): Set<number> {
  const group = loadLabels().find((top) => top.id === 1)
  return new Set((group?.children ?? []).map((leaf) => leaf.id))
}

// ---- Pixels ----

// A piece of the page, in CSS px
export type Clip = { x: number; y: number; width: number; height: number }

export function captureClip(page: Page, clip: Clip): Promise<Buffer> {
  return page.screenshot({ clip })
}

// Pixels a channel has to differ by, added up over red, green and blue, to count as changed:
// more than the noise of two decodings of the same terrain, less than a faded marker over it
const CHANGED_PIXEL_DELTA = 40

// How many pixels two captures of the same piece of the page differ in. The map is a canvas:
// nothing of what it draws is in the DOM, so whether something is drawn on it is told from its
// pixels: the piece with it is compared to the piece without
export async function countChangedPixels(
  page: Page,
  before: Buffer,
  after: Buffer,
): Promise<number> {
  // Typed as a tuple, so that the page function's parameters are known one by one
  const captures: [string, string, number] = [
    before.toString('base64'),
    after.toString('base64'),
    CHANGED_PIXEL_DELTA,
  ]
  return page.evaluate(async ([first, second, delta]) => {
    const decode = async (png: string) => {
      const img = new Image()
      img.src = `data:image/png;base64,${png}`
      await img.decode()
      return img
    }
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) return 0
    const pixels = async (png: string) => {
      const img = await decode(png)
      canvas.width = img.width
      canvas.height = img.height
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0)
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data
    }
    const one = await pixels(first)
    const two = await pixels(second)
    let count = 0
    for (let i = 0; i < one.length; i += 4) {
      const change =
        Math.abs(one[i] - two[i]) +
        Math.abs(one[i + 1] - two[i + 1]) +
        Math.abs(one[i + 2] - two[i + 2])
      if (change > delta) {
        count++
      }
    }
    return count
  }, captures)
}

// ---- Floors ----

// The floor definitions of a map as the app reads them: the snapshot's floors.json where it has
// one (it is missing from older snapshots), and none otherwise, in which case the app infers the
// floors from the points
function loadFloors(slug: string): FloorGroupDef[] | undefined {
  if (WITHOUT_FLOORS) return undefined
  let parsed: FloorGroupDef[]
  try {
    parsed = loadJson<FloorGroupDef[]>(`${slug}/floors.json`)
  } catch {
    return undefined
  }
  return parsed.length > 0 ? parsed : undefined
}

// The floors of a map, exactly as the app builds them. Building them walks every point of the
// map, so it happens once per map
const floorSetsBySlug = new Map<string, ReturnType<typeof buildFloorSets>>()
function floorSets(slug: string): ReturnType<typeof buildFloorSets> {
  let sets = floorSetsBySlug.get(slug)
  if (!sets) {
    sets = buildFloorSets(loadPoints(slug), loadFloors(slug))
    floorSetsBySlug.set(slug, sets)
  }
  return sets
}

// The floors of a layered location: order, codes and names as the app shows them
export function floorsOf(slug: string, groupId: number): readonly Floor[] {
  return floorSets(slug).get(groupId)?.floors ?? []
}

// The points the snapshot names as opening a floor of a layered location
export function entrancePointIds(slug: string): ReadonlySet<number> {
  const ids = new Set<number>()
  for (const location of floorSets(slug).values()) {
    for (const floor of location.floors) {
      for (const id of floor.entrances) {
        ids.add(id)
      }
    }
  }
  return ids
}

// What the button of a floor reads where there is room for its name
export function floorButtonText(floor: Floor): string {
  return floor.name ? `${floor.code} ${floor.name}` : floor.code
}

// Shows a type that is not among the opening ones: its group starts folded
export async function showType(page: Page, groupName: string, typeName: string): Promise<void> {
  const layers = page.locator('aside')
  await layers.getByRole('button', { name: new RegExp(groupName) }).click()
  await layers.getByText(typeName, { exact: true }).click()
  await expect(
    page.getByText(
      markerTotal(defaultSelectionPoints().length + pointsOfLabel(TEYVAT, typeName).length),
    ),
  ).toBeVisible({ timeout: 15_000 })
}

// ---- The way in ----

// What a test shows the way in for: a marker on a floor of the opening selection, and two more
// markers near it to stand in for the points that open the floor
export type WayInCase = {
  target: SnapshotPoint
  entrances: readonly [SnapshotPoint, SnapshotPoint]
  // The view the app flies to: the three of them in the room the insets leave, at a zoom of the
  // map. Game coords go to world px the way the app converts them
  view: { x: number; y: number; zoom: number }
}

// How far from the target the stand-ins lie: near enough for the fitted view to be close to the
// markers' own scale, apart enough for a line to be drawn between them
const STAND_IN_MIN_DISTANCE = 150
const STAND_IN_MAX_DISTANCE = 450

// The first marker that has all of it, and whose fitted view lies inside the map: at an edge the
// camera pulls a view back in, and the flight would not end where the fit says.
export function wayInCase(viewport: Viewport, slug = TEYVAT): WayInCase {
  const meta = loadMeta(slug)
  const points = defaultSelectionPoints(slug)
  const distance = (a: SnapshotPoint, b: SnapshotPoint) => Math.hypot(a.x - b.x, a.y - b.y)
  const { cols, rows } = tileGridSize(meta, 0)
  for (const target of points) {
    if (!target.iconSign || target.groupId === undefined || target.floorId === undefined) continue
    const [first, second] = points
      .filter((p) => {
        if (p.iconSign) return false
        const far = distance(p, target)
        return far >= STAND_IN_MIN_DISTANCE && far <= STAND_IN_MAX_DISTANCE
      })
      .sort((a, b) => distance(a, target) - distance(b, target))
    if (!first || !second) continue
    const world = (p: SnapshotPoint) => ({ x: p.x + meta.origin[0], y: p.y + meta.origin[1] })
    const bounds = boundsOf([target, first, second].map(world))
    if (!bounds) continue
    const view = fitView(bounds, viewport, mapInsets(viewport), {
      min: meta.minZoom,
      max: meta.maxZoom,
    })
    const halfWidth = viewport.width / 2 / 2 ** view.zoom
    const halfHeight = viewport.height / 2 / 2 ** view.zoom
    const inside =
      view.x >= halfWidth &&
      view.x + halfWidth <= cols * 256 &&
      view.y >= halfHeight &&
      view.y + halfHeight <= rows * 256
    if (inside) {
      return { target, entrances: [first, second], view }
    }
  }
  throw new Error(`no marker on "${slug}" has a way in to show`)
}

// Where a point lies on screen at a view of the map (world px and zoom), as homeScreenPosition
// does for the opening view
export function screenPositionAt(
  slug: string,
  point: { x: number; y: number },
  view: { x: number; y: number; zoom: number },
  viewport: Viewport,
): { x: number; y: number } {
  const meta = loadMeta(slug)
  const scale = 2 ** view.zoom
  return {
    x: (point.x + meta.origin[0] - view.x) * scale + viewport.width / 2,
    y: (point.y + meta.origin[1] - view.y) * scale + viewport.height / 2,
  }
}
