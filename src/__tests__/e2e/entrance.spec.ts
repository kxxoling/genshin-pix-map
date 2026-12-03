import type { Page } from '@playwright/test'
import { floorHeading } from '../../data/floors'
import {
  captureClip,
  countChangedPixels,
  defaultSelectionPoints,
  expect,
  findTappableMarker,
  floorsOf,
  homeScreenPosition,
  markerTotal,
  pointsOfLabel,
  type SnapshotPoint,
  showType,
  test,
  type Viewport,
} from './fixtures'

// The viewport the project runs its tests at
const VIEWPORT: Viewport = { width: 1280, height: 720 }

const areaPill = (page: Page) => page.getByRole('status', { name: 'Area on view' })
const panel = (page: Page) => page.getByRole('region', { name: 'Selected marker' })
// A line of the debug HUD (dev-only), which reports what the canvas shows
const hudLine = (page: Page, text: string | RegExp) =>
  page.locator('.font-mono.text-right').getByText(text, { exact: false })
// Every tile the view asks for is on the canvas: a capture is then the finished view
async function tilesSettled(page: Page): Promise<void> {
  await expect(hudLine(page, /^tiles .*\/ 0 pending$/)).toBeVisible()
}

// The snapshot's floors.json, replaced by one that defines the entrances a test needs: what a
// test checks must not depend on whether the checked-out snapshot has the file at all
async function mockFloors(page: Page, definitions: object[]): Promise<void> {
  await page.route('**/map-data/data/teyvat/floors.json', (route) =>
    route.fulfill({ json: definitions }),
  )
}

async function openTeyvat(page: Page) {
  await page.goto('./')
  await expect(page.getByText(markerTotal(defaultSelectionPoints().length))).toBeVisible({
    timeout: 30_000,
  })
}

async function tapMarker(page: Page, marker: { x: number; y: number }) {
  const at = homeScreenPosition('teyvat', marker, VIEWPORT)
  await page.mouse.click(at.x, at.y)
}

// A spot on Teyvat's opening view clear of every opening marker and of what the app lays over
// the map: candidates on a grid over the map, of which the first that can be tapped is taken
function clearSpot(): SnapshotPoint {
  const candidates: SnapshotPoint[] = []
  for (let x = -10500; x <= 4500; x += 250) {
    for (let y = -8500; y <= 6500; y += 250) {
      candidates.push({ id: -1, labelId: 0, x, y })
    }
  }
  return findTappableMarker('teyvat', () => true, VIEWPORT, candidates, defaultSelectionPoints())
}

test('an entrance marker leads down into its location, and back up from it', async ({ page }) => {
  const spot = clearSpot()
  const location = {
    id: 900001,
    name: '',
    groundName: '提瓦特',
    floors: [
      { id: 900001, name: '测试·上层', short: 'B1' },
      { id: 900002, name: '测试·下层', short: 'B2' },
    ],
  }
  // What the spot shows without the marker, to tell the marker's own pixels by
  await mockFloors(page, [{ ...location, entrance: [0, 0] }])
  await openTeyvat(page)
  await expect(hudLine(page, 'entrances 0 shown')).toBeVisible()
  await tilesSettled(page)
  const at = homeScreenPosition('teyvat', spot, VIEWPORT)
  const clip = { x: Math.round(at.x) - 16, y: Math.round(at.y) - 16, width: 32, height: 32 }
  const without = await captureClip(page, clip)

  // A later route answers first
  await mockFloors(page, [{ ...location, entrance: [spot.x, spot.y] }])
  await page.reload()
  await expect(hudLine(page, 'entrances 1 shown')).toBeVisible()
  await tilesSettled(page)
  await expect(areaPill(page)).toHaveCount(0)
  // The marker is on the canvas: a disc where the terrain had nothing (receded at this zoom,
  // but a disc still)
  const changed = await countChangedPixels(page, without, await captureClip(page, clip))
  expect(changed).toBeGreaterThan(150)

  await tapMarker(page, spot)
  // Down into the first floor listed, selecting nothing on the way
  await expect(areaPill(page)).toContainText(floorHeading({ code: 'B1', name: '测试·上层' }, 1, 2))
  await expect(panel(page)).toHaveCount(0)

  // From any floor of the location the marker is the way out
  await areaPill(page).getByRole('button', { name: 'B2', exact: true }).click()
  await expect(areaPill(page)).toContainText(floorHeading({ code: 'B2', name: '测试·下层' }, 2, 2))
  await tapMarker(page, spot)
  await expect(areaPill(page)).toHaveCount(0)
})

test('a cave mouth that opens a floor is a door between the surface and that floor', async ({
  page,
}) => {
  const mouths = pointsOfLabel('teyvat', '洞口')
  // At a location with another floor beyond the one the mouth opens, so that there is a floor
  // to go on to from the mouth's panel
  const marker = findTappableMarker(
    'teyvat',
    (p) => !p.iconSign && p.groupId !== undefined && floorsOf('teyvat', p.groupId).length >= 2,
    VIEWPORT,
    mouths,
  )
  // The snapshot names this mouth as the point that opens the first floor below it; the
  // location's other floors follow, as the points know them
  const beyond = floorsOf('teyvat', marker.groupId as number)
    .map((floor) => floor.id)
    .filter((id) => id !== marker.floorId)
  await mockFloors(page, [
    {
      id: marker.groupId,
      name: '',
      groundName: '提瓦特',
      entrance: [0, 0],
      floors: [
        { id: marker.floorId, name: '测试·洞窟', short: 'B1', entrances: [marker.id] },
        ...beyond.map((id, index) => ({
          id,
          name: `测试·第${index + 2}层`,
          short: `B${index + 2}`,
        })),
      ],
    },
  ])
  const count = beyond.length + 1
  await openTeyvat(page)
  await showType(page, '地标', '洞口')

  await tapMarker(page, marker)
  await expect(areaPill(page)).toContainText(
    floorHeading({ code: 'B1', name: '测试·洞窟' }, 1, count),
  )
  // The mouth itself is above ground still: the panel says so, lists the floors below it, and
  // marks the one on view
  const info = panel(page)
  await expect(info).toContainText(`Surface · ${count} ${count === 1 ? 'floor' : 'floors'} below`)
  const buttons = info.getByRole('list', { name: 'Floors' }).getByRole('button')
  await expect(buttons).toHaveCount(count)
  await expect(buttons.nth(0)).toHaveAttribute('aria-current', 'true')

  // On to another floor from the panel
  await buttons.nth(1).click()
  await expect(areaPill(page)).toContainText(
    floorHeading({ code: 'B2', name: '测试·第2层' }, 2, count),
  )
  // The mouth tapped from there brings back the floor it opens
  await tapMarker(page, marker)
  await expect(areaPill(page)).toContainText(
    floorHeading({ code: 'B1', name: '测试·洞窟' }, 1, count),
  )
  // Tapped once more, on the floor it opens, it is the way back up
  await tapMarker(page, marker)
  await expect(areaPill(page)).toHaveCount(0)
  await expect(panel(page)).toBeVisible()
})

test('a marker standing where an entrance marker stands keeps its tap', async ({ page }) => {
  // Every opening marker is a teleport point; this one is on the surface
  const marker = findTappableMarker('teyvat', (p) => !p.iconSign, VIEWPORT)
  await mockFloors(page, [
    {
      id: 900001,
      name: '',
      groundName: '提瓦特',
      entrance: [marker.x, marker.y],
      floors: [{ id: 900001, name: '测试·入口', short: '' }],
    },
  ])
  await openTeyvat(page)
  await expect(hudLine(page, 'entrances 1 shown')).toBeVisible()

  await tapMarker(page, marker)
  // The marker was reached: it is selected, and being a teleport point on the surface it leaves
  // the surface on view
  await expect(panel(page)).toContainText('传送锚点')
  await expect(areaPill(page)).toHaveCount(0)
})
