import type { Locator, Page } from '@playwright/test'
import {
  defaultSelectionPoints,
  expect,
  findTappableMarker,
  floorsOfGroup,
  homeScreenPosition,
  markerTotal,
  pointsOfLabel,
  type SnapshotPoint,
  teleportLabelIds,
  test,
  type Viewport,
} from './fixtures'

// The viewport the project runs its tests at
const VIEWPORT: Viewport = { width: 1280, height: 720 }

const panel = (page: Page) => page.getByRole('region', { name: 'Selected marker' })
const collected = (page: Page) => page.getByRole('checkbox', { name: 'Collected' })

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
  Boolean(p.iconSign) && p.groupId !== undefined && floorsOfGroup('teyvat', p.groupId).length >= 3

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
  const floors = floorsOfGroup('teyvat', marker.groupId as number)
  const position = floors.indexOf(marker.floorId as number) + 1
  await openTeyvat(page)
  await tapMarker(page, marker)

  const info = panel(page)
  await expect(info).toBeVisible()
  await expect(info).toContainText(`Underground · floor ${position} of ${floors.length}`)
  const chips = info.getByRole('list', { name: 'Floors' }).getByRole('listitem')
  await expect(chips).toHaveCount(floors.length)
  // Without floor definitions the chips carry the code alone, and the marker's own is the current one
  for (const [index, chip] of (await chips.all()).entries()) {
    await expect(chip).toHaveText(`B${index + 1}`)
    await expectCurrentFloor(chip, index === position - 1)
  }
})

test('the floors and their names come from floors.json where the snapshot has it', async ({
  page,
}) => {
  const marker = findTappableMarker('teyvat', onAFloor, VIEWPORT)
  const ids = floorsOfGroup('teyvat', marker.groupId as number)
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

  const chips = panel(page).getByRole('list', { name: 'Floors' }).getByRole('listitem')
  await expect(chips).toHaveCount(ids.length)
  for (const [index, definition] of definitions[0].floors.entries()) {
    await expect(chips.nth(index)).toHaveText(`${definition.short} ${definition.name}`)
    await expectCurrentFloor(chips.nth(index), definition.id === marker.floorId)
  }
})

test('a marker above a layered location lists the floors below it', async ({ page }) => {
  // Cave mouths (洞口) are above ground where a location with floors underneath begins
  const mouths = pointsOfLabel('teyvat', '洞口')
  const marker = findTappableMarker('teyvat', onTheSurface, VIEWPORT, mouths)
  const floors = floorsOfGroup('teyvat', marker.groupId as number)
  await openTeyvat(page)
  await showType(page, '地标', '洞口')

  await tapMarker(page, marker)
  const info = panel(page)
  await expect(info).toContainText(
    `Surface · ${floors.length} ${floors.length === 1 ? 'floor' : 'floors'} below`,
  )
  await expect(info.getByRole('list', { name: 'Floors' }).getByRole('listitem')).toHaveCount(
    floors.length,
  )
  // None of them is the marker's own: it is above ground
  await expect(info.locator('[aria-current="true"]')).toHaveCount(0)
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
  })
})
