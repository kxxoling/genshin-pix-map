import type { Locator, Page } from '@playwright/test'
import { type Floor, floorHeading } from '../../data/floors'
import {
  defaultSelectionPoints,
  expect,
  findTappableMarker,
  floorButtonText,
  floorsOf,
  homeScreenPosition,
  markerTotal,
  openMap,
  pointsOfLabel,
  type SnapshotPoint,
  teleportLabelIds,
  test,
  type Viewport,
} from './fixtures'

// The viewport the project runs its tests at
const VIEWPORT: Viewport = { width: 1280, height: 720 }

const panel = (page: Page) => page.getByRole('region', { name: 'Selected marker' })
const areaPill = (page: Page) => page.getByRole('status', { name: 'Area on view' })
const collected = (page: Page) => page.getByRole('checkbox', { name: 'Collected' })
// The floors of a location, as buttons, wherever they are shown
const floorButtons = (scope: Page | Locator) =>
  scope.getByRole('list', { name: 'Floors' }).getByRole('button')
// A floor's button in the marker's panel (code and name) and in the pill (code alone)
const panelFloorButton = (page: Page, floor: Floor) =>
  panel(page).getByRole('button', { name: floorButtonText(floor), exact: true })
const pillFloorButton = (page: Page, floor: Floor) =>
  areaPill(page).getByRole('button', { name: floor.code, exact: true })

// Opens Teyvat and waits until its opening markers are on screen
async function openTeyvat(page: Page) {
  await page.goto('./')
  await expect(page.getByText(markerTotal(defaultSelectionPoints().length))).toBeVisible({
    timeout: 30_000,
  })
}

async function tapMarker(page: Page, marker: SnapshotPoint, viewport: Viewport = VIEWPORT) {
  const at = homeScreenPosition('teyvat', marker, viewport)
  await page.mouse.click(at.x, at.y)
}

// Shows a type that is not among the opening ones: its group starts folded
async function showType(page: Page, groupName: string, typeName: string) {
  const layers = page.locator('aside')
  await layers.getByRole('button', { name: new RegExp(groupName) }).click()
  await layers.getByText(typeName, { exact: true }).click()
  await expect(
    page.getByText(
      markerTotal(defaultSelectionPoints().length + pointsOfLabel('teyvat', typeName).length),
    ),
  ).toBeVisible({ timeout: 15_000 })
}

// The id the app knows a snapshot point under
const markerId = (point: SnapshotPoint) => `off-${point.id}`

// Only the floor the marker is on carries aria-current; the other floors carry none at all
async function expectCurrentFloor(chip: Locator, current: boolean) {
  if (current) {
    await expect(chip).toHaveAttribute('aria-current', 'true')
  } else {
    await expect(chip).not.toHaveAttribute('aria-current', 'true')
  }
}

async function collectedIds(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const stored = JSON.parse(localStorage.getItem('genshin-map-ui') ?? '{}') as {
      state?: { checkedMarkerIds?: Record<string, true> }
    }
    return Object.keys(stored.state?.checkedMarkerIds ?? {})
  })
}

// On a floor of a layered location with at least three floors, so that "which of how many"
// has something to say. Every opening marker is a teleport point.
const onAFloor = (p: SnapshotPoint) =>
  Boolean(p.iconSign) && p.groupId !== undefined && floorsOf('teyvat', p.groupId).length >= 3

const onTheSurface = (p: SnapshotPoint) => !p.iconSign

// A common chest (普通的宝箱) that stands clear of the opening markers: something collectible
function tappableChest(): SnapshotPoint {
  const chests = pointsOfLabel('teyvat', '普通的宝箱')
  return findTappableMarker('teyvat', onTheSurface, VIEWPORT, chests, defaultSelectionPoints())
}

test('markers underground are on the map from the start, with the rest', async ({ page }) => {
  const underground = defaultSelectionPoints().filter((p) => p.iconSign).length
  expect(underground).toBeGreaterThan(0)
  await openTeyvat(page)
  // The opening total counts both kinds; it used to leave the underground ones out
  await expect(page.getByText(markerTotal(defaultSelectionPoints().length))).toBeVisible()
})

test('a teleport point cannot be collected', async ({ page }) => {
  const teleport = teleportLabelIds()
  expect(teleport.size).toBeGreaterThan(0)
  const marker = findTappableMarker('teyvat', onTheSurface, VIEWPORT)
  expect(teleport.has(marker.labelId)).toBe(true)

  await openTeyvat(page)
  await tapMarker(page, marker)

  await expect(panel(page)).toBeVisible()
  await expect(panel(page)).toContainText('传送锚点')
  await expect(collected(page)).toHaveCount(0)
  expect(await collectedIds(page)).toEqual([])
})

test('a tap selects a collectible marker without collecting it; that happens in its panel', async ({
  page,
}) => {
  const marker = tappableChest()
  await openTeyvat(page)
  await showType(page, '露天宝箱', '普通的宝箱')
  await tapMarker(page, marker)

  await expect(panel(page)).toBeVisible()
  await expect(panel(page)).toContainText('普通的宝箱')
  await expect(collected(page)).not.toBeChecked()
  expect(await collectedIds(page)).toEqual([])

  await collected(page).click()
  await expect(collected(page)).toBeChecked()
  expect(await collectedIds(page)).toEqual([markerId(marker)])

  await collected(page).click()
  await expect(collected(page)).not.toBeChecked()
  expect(await collectedIds(page)).toEqual([])
})

test('a marker with nothing underneath says nothing about floors', async ({ page }) => {
  const marker = findTappableMarker(
    'teyvat',
    (p) => !p.iconSign && p.groupId === undefined,
    VIEWPORT,
  )
  await openTeyvat(page)
  await tapMarker(page, marker)

  await expect(panel(page)).toBeVisible()
  await expect(panel(page)).not.toContainText('Underground')
  await expect(panel(page)).not.toContainText('Surface')
  await expect(panel(page).getByRole('list', { name: 'Floors' })).toHaveCount(0)
})

test('a marker on a floor says which floor it is on and how many there are', async ({ page }) => {
  const marker = findTappableMarker('teyvat', onAFloor, VIEWPORT)
  const floors = floorsOf('teyvat', marker.groupId as number)
  const position = floors.findIndex((floor) => floor.id === marker.floorId) + 1
  await openTeyvat(page)
  await tapMarker(page, marker)

  const info = panel(page)
  await expect(info).toBeVisible()
  await expect(info).toContainText(floorHeading(floors[position - 1], position, floors.length))
  const buttons = floorButtons(info)
  await expect(buttons).toHaveCount(floors.length)
  // Every opening marker is a teleport point, so the tap put the marker's own floor on view
  for (const [index, button] of (await buttons.all()).entries()) {
    await expect(button).toHaveText(floorButtonText(floors[index]))
    await expectCurrentFloor(button, index === position - 1)
  }
})

test('the floors and their names come from floors.json where the snapshot has it', async ({
  page,
}) => {
  const marker = findTappableMarker('teyvat', onAFloor, VIEWPORT)
  const ids = floorsOf('teyvat', marker.groupId as number).map((floor) => floor.id)
  // Listed deepest floor first, so that it is the file's order that shows, not the ids'
  const definitions = [
    {
      id: marker.groupId,
      name: '',
      groundName: '提瓦特',
      floors: [...ids].reverse().map((id, index) => ({
        id,
        name: `第${ids.length - index}层的名字`,
        short: `B${ids.length - index}`,
      })),
    },
  ]
  await page.route('**/map-data/data/teyvat/floors.json', (route) =>
    route.fulfill({ json: definitions }),
  )

  await openTeyvat(page)
  await tapMarker(page, marker)

  const buttons = floorButtons(panel(page))
  await expect(buttons).toHaveCount(ids.length)
  for (const [index, definition] of definitions[0].floors.entries()) {
    await expect(buttons.nth(index)).toHaveText(`${definition.short} ${definition.name}`)
    await expectCurrentFloor(buttons.nth(index), definition.id === marker.floorId)
  }
})

// A 1x1 opaque PNG: the smallest picture a floor map can be
const FLOOR_MAP_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
  'base64',
)

// Mocks a snapshot whose floors.json gives a map image to the marker's floor, and to no other
// floor of its location, and serves that image with `response`. Returns the image requests made,
// in order.
async function mockFloorMap(
  page: Page,
  marker: SnapshotPoint,
  response: { contentType: string; body: string | Buffer },
): Promise<string[]> {
  const ids = floorsOf('teyvat', marker.groupId as number).map((floor) => floor.id)
  const definitions = [
    {
      id: marker.groupId,
      name: '',
      groundName: '提瓦特',
      floors: ids.map((id, index) => ({
        id,
        name: `第${index + 1}层的名字`,
        short: `B${index + 1}`,
        ...(id === marker.floorId
          ? {
              overlay: {
                file: `overlays/${id}.png`,
                left: marker.x - 500,
                top: marker.y - 500,
                right: marker.x + 500,
                bottom: marker.y + 500,
              },
            }
          : {}),
      })),
    },
  ]
  const requested: string[] = []
  await page.route('**/map-data/data/teyvat/floors.json', (route) =>
    route.fulfill({ json: definitions }),
  )
  await page.route('**/map-data/data/teyvat/overlays/*.png', (route) => {
    requested.push(route.request().url())
    return route.fulfill(response)
  })
  return requested
}

test('the floor on view shows its own map image over the base map', async ({ page }) => {
  const marker = findTappableMarker('teyvat', onAFloor, VIEWPORT)
  const ids = floorsOf('teyvat', marker.groupId as number).map((floor) => floor.id)
  const other = ids.indexOf(marker.floorId as number) === 0 ? 1 : 0
  const requested = await mockFloorMap(page, marker, {
    contentType: 'image/png',
    body: FLOOR_MAP_PNG,
  })
  // The debug HUD reports the floor map by a line of its own
  const floorMap = page.getByText(/^floor map /)

  await openTeyvat(page)
  await expect(floorMap).toHaveCount(0)

  await tapMarker(page, marker)
  await expect(page.getByText('floor map shown')).toBeVisible()
  // It was the floor's own image, and nothing was asked for before the floor came on view
  expect(requested).toHaveLength(1)
  expect(requested[0]?.endsWith(`/teyvat/overlays/${marker.floorId}.png`)).toBe(true)

  // Another floor of the location, which the snapshot gives no image, shows the base map alone
  await floorButtons(areaPill(page)).nth(other).click()
  await expect(floorMap).toHaveCount(0)
  await expect(page.getByText(markerTotal(defaultSelectionPoints().length))).toBeVisible()
  expect(requested).toHaveLength(1)

  // So does the surface; back on the floor, its image is back
  await areaPill(page).getByRole('button', { name: 'Surface' }).click()
  await expect(floorMap).toHaveCount(0)
  await tapMarker(page, marker)
  await expect(page.getByText('floor map shown')).toBeVisible()
})

test('a floor map that fails to load is reported and leaves the map working', async ({ page }) => {
  const marker = findTappableMarker('teyvat', onAFloor, VIEWPORT)
  // What a dev server answers a file the snapshot lacks: the page itself, not a picture
  await mockFloorMap(page, marker, {
    contentType: 'text/html',
    body: '<!doctype html><title>x</title>',
  })

  await openTeyvat(page)
  await tapMarker(page, marker)

  await expect(page.getByText('floor map failed')).toBeVisible()
  await expect(areaPill(page)).toBeVisible()
  await expect(page.getByText(markerTotal(defaultSelectionPoints().length))).toBeVisible()
})

test('the floor buttons change the floor on view, from the panel and from the pill', async ({
  page,
}) => {
  const marker = findTappableMarker('teyvat', onAFloor, VIEWPORT)
  const floors = floorsOf('teyvat', marker.groupId as number)
  const position = floors.findIndex((floor) => floor.id === marker.floorId) + 1
  // Two other floors to go to; the location has three floors at the least
  const [other, third] = [1, 2, 3].filter((number) => number !== position)
  const onView = (number: number) => floorHeading(floors[number - 1], number, floors.length)
  await openTeyvat(page)
  await tapMarker(page, marker)
  await expect(areaPill(page)).toContainText(onView(position))

  // From the marker's panel. The panel keeps saying where the marker is, and marks the
  // floor on view rather than the marker's own
  await panelFloorButton(page, floors[other - 1]).click()
  await expect(areaPill(page)).toContainText(onView(other))
  await expect(panel(page)).toContainText(onView(position))
  await expectCurrentFloor(panelFloorButton(page, floors[other - 1]), true)
  await expectCurrentFloor(panelFloorButton(page, floors[position - 1]), false)

  // From the pill, once nothing is selected
  await page.getByRole('button', { name: 'Deselect marker' }).click()
  await expect(panel(page)).toHaveCount(0)
  await pillFloorButton(page, floors[third - 1]).click()
  await expect(areaPill(page)).toContainText(onView(third))
  await areaPill(page).getByRole('button', { name: 'Surface' }).click()
  await expect(areaPill(page)).toHaveCount(0)
})

test('from above a location, a floor button goes down to that floor', async ({ page }) => {
  // Cave mouths (洞口) stand above ground at a location with floors underneath
  const mouths = pointsOfLabel('teyvat', '洞口')
  const marker = findTappableMarker('teyvat', onTheSurface, VIEWPORT, mouths)
  const floors = floorsOf('teyvat', marker.groupId as number)
  await openTeyvat(page)
  await showType(page, '地标', '洞口')

  await tapMarker(page, marker)
  await expect(areaPill(page)).toHaveCount(0)
  await floorButtons(panel(page)).nth(0).click()
  await expect(areaPill(page)).toContainText(floorHeading(floors[0], 1, floors.length))
})

test('a marker above a layered location lists the floors below it', async ({ page }) => {
  // Cave mouths (洞口) are above ground where a location with floors underneath begins
  const mouths = pointsOfLabel('teyvat', '洞口')
  const marker = findTappableMarker('teyvat', onTheSurface, VIEWPORT, mouths)
  const floors = floorsOf('teyvat', marker.groupId as number)
  await openTeyvat(page)
  await showType(page, '地标', '洞口')

  await tapMarker(page, marker)
  const info = panel(page)
  await expect(info).toContainText(
    `Surface · ${floors.length} ${floors.length === 1 ? 'floor' : 'floors'} below`,
  )
  await expect(floorButtons(info)).toHaveCount(floors.length)
  // None of them is on view: the marker is above ground
  await expect(info.locator('[aria-current="true"]')).toHaveCount(0)
  // Nor has the map switched to a floor: a marker that is not a teleport point only selects
  await expect(areaPill(page)).toHaveCount(0)
})

test('tapping a teleport point switches the map to its floor; the surface is a tap away', async ({
  page,
}) => {
  const marker = findTappableMarker('teyvat', onAFloor, VIEWPORT)
  const floors = floorsOf('teyvat', marker.groupId as number)
  const position = floors.findIndex((floor) => floor.id === marker.floorId) + 1
  const heading = floorHeading(floors[position - 1], position, floors.length)
  await openTeyvat(page)
  await expect(areaPill(page)).toHaveCount(0)

  await tapMarker(page, marker)
  await expect(areaPill(page)).toContainText(heading)

  // The pill outlives the selection and offers the way back up
  await page.getByRole('button', { name: 'Deselect marker' }).click()
  await expect(panel(page)).toHaveCount(0)
  await expect(areaPill(page)).toContainText(heading)
  await areaPill(page).getByRole('button', { name: 'Surface' }).click()
  await expect(areaPill(page)).toHaveCount(0)

  // A teleport point on the surface brings the surface back as well
  await tapMarker(page, marker)
  await expect(areaPill(page)).toContainText(heading)
  const surface = findTappableMarker(
    'teyvat',
    onTheSurface,
    VIEWPORT,
    defaultSelectionPoints().filter((p) => p.id !== marker.id),
  )
  await tapMarker(page, surface)
  await expect(areaPill(page)).toHaveCount(0)
  await expect(panel(page)).toContainText('传送锚点')
})

test('leaving for another region or map shows the surface again', async ({ page }) => {
  const marker = findTappableMarker('teyvat', onAFloor, VIEWPORT)
  const rail = page.getByRole('navigation', { name: 'Map switcher' })

  await openTeyvat(page)
  await tapMarker(page, marker)
  await expect(areaPill(page)).toBeVisible()
  await rail.getByRole('button', { name: 'Liyue', exact: true }).click()
  await expect(areaPill(page)).toHaveCount(0)

  // Back to the opening view, where the marker can be tapped where it was
  await page.reload()
  await expect(page.getByText(markerTotal(defaultSelectionPoints().length))).toBeVisible({
    timeout: 30_000,
  })
  await tapMarker(page, marker)
  await expect(areaPill(page)).toBeVisible()
  // Another map has no such floor, and coming back to Teyvat means picking a region, which
  // shows the surface on its own. What a user sees after the round trip is the surface.
  await openMap(page, 'enkanomiya')
  await openMap(page, 'teyvat')
  await expect(areaPill(page)).toHaveCount(0)
})

test.describe('on a small screen', () => {
  const small: Viewport = { width: 600, height: 900 }
  test.use({ viewport: small })

  test('the debug HUD keeps the bottom-right corner and the marker panel sits above it', async ({
    page,
  }) => {
    const marker = findTappableMarker('teyvat', onAFloor, small)
    await openTeyvat(page)
    await tapMarker(page, marker, small)

    const info = panel(page)
    await info.waitFor()
    const box = await info.boundingBox()
    expect(box).not.toBeNull()
    expect(box?.x).toBeGreaterThanOrEqual(0)
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(small.width)
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(small.height)

    // The HUD belongs in the corner, a margin's width from both edges
    const hud = await page.locator('.font-mono.text-right').boundingBox()
    expect(hud).not.toBeNull()
    expect(small.height - ((hud?.y ?? 0) + (hud?.height ?? 0))).toBeLessThanOrEqual(16)
    expect(small.width - ((hud?.x ?? 0) + (hud?.width ?? 0))).toBeLessThanOrEqual(16)

    const overlaps =
      (box?.x ?? 0) < (hud?.x ?? 0) + (hud?.width ?? 0) &&
      (hud?.x ?? 0) < (box?.x ?? 0) + (box?.width ?? 0) &&
      (box?.y ?? 0) < (hud?.y ?? 0) + (hud?.height ?? 0) &&
      (hud?.y ?? 0) < (box?.y ?? 0) + (box?.height ?? 0)
    expect(overlaps).toBe(false)

    // The area pill names the floor from the top center
    const pill = await areaPill(page).boundingBox()
    expect(pill).not.toBeNull()
    expect(pill?.y).toBeGreaterThanOrEqual(0)
    expect((pill?.x ?? 0) + (pill?.width ?? 0)).toBeLessThanOrEqual(small.width)
  })
})
