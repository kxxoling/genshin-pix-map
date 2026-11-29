import type { Page } from '@playwright/test'
import { expect, labelPointCount, loadMaps, mapName, test } from './fixtures'

// Every switcher row is a button with its name as the accessible label
const switcher = (page: Page) => page.getByRole('navigation', { name: 'Map switcher' })

// HUD text for the marker total (dev-only HUD). The lookahead stops a total from matching a
// longer one that starts with the same digits (824 must not match 8240).
const markerTotal = (total: number) => new RegExp(`markers \\d+ / ${total}(?!\\d)`)

// The rail is English UI copy: anything but printable ASCII (letters, digits, spaces, punctuation) is out of place
const NON_PRINTABLE_ASCII = /[^\x20-\x7E]/

test('renders the map canvas on startup', async ({ page }) => {
  await page.goto('./')
  await expect(page.locator('canvas')).toBeVisible()
})

test('HUD shows marker stats from the official snapshot', async ({ page }) => {
  await page.goto('./')
  const total = await import('./fixtures').then((m) => m.expectedDefaultMarkerCount())
  await expect(page.getByText(markerTotal(total))).toBeVisible({
    timeout: 30_000,
  })
})

test('layer panel filters point types and persists', async ({ page }) => {
  await page.goto('./')
  const total = await import('./fixtures').then((m) => m.expectedDefaultMarkerCount())
  const statues = labelPointCount('七天神像')
  await expect(page.getByText(markerTotal(total))).toBeVisible({
    timeout: 30_000,
  })

  // First group (waypoints) starts open: unchecking 七天神像 drops the total
  await page.getByText('七天神像', { exact: true }).click()
  await expect(page.getByText(markerTotal(total - statues))).toBeVisible({ timeout: 15_000 })

  // the selection survives reload (zustand persist -> localStorage)
  await page.reload()
  await expect(page.getByText(markerTotal(total - statues))).toBeVisible({ timeout: 30_000 })
})

// The rail is UI copy and reads in English. The snapshot carries only Chinese map names, so every
// map needs an English name in the app: one added to the snapshot without it fails here instead
// of turning up as a stray Chinese row on screen.
test('the switcher rail reads in English throughout', async ({ page }) => {
  for (const map of loadMaps()) {
    expect(mapName(map.slug), `the map "${map.slug}" has no English name`).not.toMatch(
      NON_PRINTABLE_ASCII,
    )
  }

  await page.goto('./')
  await expect(switcher(page)).toBeVisible()
  const rows = switcher(page).getByRole('button')
  await expect(rows).toHaveCount(loadMaps().length)
  for (const row of await rows.all()) {
    expect(await row.textContent()).not.toMatch(NON_PRINTABLE_ASCII)
  }
})

test('map switcher lists every map in the snapshot and marks the active one', async ({ page }) => {
  await page.goto('./')
  await expect(switcher(page)).toBeVisible()
  for (const map of loadMaps()) {
    await expect(
      switcher(page).getByRole('button', { name: mapName(map.slug), exact: true }),
    ).toBeVisible()
  }
  await expect(
    switcher(page).getByRole('button', { name: mapName('teyvat'), exact: true }),
  ).toHaveAttribute('aria-current', 'true')
})

test('switching to a standalone map loads its markers, and the choice survives reload', async ({
  page,
}) => {
  await page.goto('./')
  const enkanomiya = mapName('enkanomiya')
  const expected = await import('./fixtures').then((m) =>
    m.expectedDefaultMarkerCount('enkanomiya'),
  )
  await expect(switcher(page)).toBeVisible()

  await switcher(page).getByRole('button', { name: enkanomiya, exact: true }).click()
  await expect(page.getByText(markerTotal(expected))).toBeVisible({
    timeout: 30_000,
  })
  await expect(
    switcher(page).getByRole('button', { name: enkanomiya, exact: true }),
  ).toHaveAttribute('aria-current', 'true')

  // The active map is persisted
  await page.reload()
  await expect(
    switcher(page).getByRole('button', { name: enkanomiya, exact: true }),
  ).toHaveAttribute('aria-current', 'true', { timeout: 30_000 })
})

test('layer selections are remembered per map', async ({ page }) => {
  await page.goto('./')
  const teyvatTotal = await import('./fixtures').then((m) => m.expectedDefaultMarkerCount())
  const statues = labelPointCount('七天神像')
  await expect(page.getByText(markerTotal(teyvatTotal))).toBeVisible({
    timeout: 30_000,
  })

  // Uncheck the statues on Teyvat
  await page.getByText('七天神像', { exact: true }).click()
  await expect(page.getByText(markerTotal(teyvatTotal - statues))).toBeVisible({
    timeout: 15_000,
  })

  // Enkanomiya has its own selection: its first group is untouched
  const enkanomiyaTotal = await import('./fixtures').then((m) =>
    m.expectedDefaultMarkerCount('enkanomiya'),
  )
  await switcher(page)
    .getByRole('button', { name: mapName('enkanomiya'), exact: true })
    .click()
  await expect(page.getByText(markerTotal(enkanomiyaTotal))).toBeVisible({
    timeout: 30_000,
  })

  // Back on Teyvat the statues are still unchecked
  await switcher(page)
    .getByRole('button', { name: mapName('teyvat'), exact: true })
    .click()
  await expect(page.getByText(markerTotal(teyvatTotal - statues))).toBeVisible({
    timeout: 30_000,
  })
})

// Regression: a map switch must leave exactly one canvas behind. Sibling keys that collided
// (MapCanvas and LayerPanel both keyed by the bare slug) kept the previous map's canvas in the
// DOM, stacking its tiles under the new map. React reports the collision as a console error on
// the first render, which is the deterministic signal; the canvas count describes the symptom
// but depends on when a leaked renderer finishes initializing.
test('switching maps never leaves a stale canvas behind', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto('./')
  await expect(page.locator('canvas')).toHaveCount(1)
  const total = await import('./fixtures').then((m) => m.expectedDefaultMarkerCount())
  await expect(page.getByText(markerTotal(total))).toBeVisible({ timeout: 30_000 })
  // Any console error this early is a defect: duplicate keys, failed renders, thrown effects
  expect(errors).toEqual([])

  for (const slug of ['frostmoon', 'enkanomiya', 'teyvat', 'frostmoon']) {
    const name = mapName(slug)
    await switcher(page).getByRole('button', { name, exact: true }).click()
    await expect(switcher(page).getByRole('button', { name, exact: true })).toHaveAttribute(
      'aria-current',
      'true',
    )
    await expect(page.locator('canvas')).toHaveCount(1)
  }
  expect(errors).toEqual([])
})

// A map remembered from an earlier snapshot that the current one no longer ships must not trap
// the app: the screen falls back to Teyvat and the store has to follow it, or per-map writes
// (the default layer selection) land under the dropped slug and re-trigger without end.
test('a persisted map missing from the snapshot falls back to Teyvat', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(String(e)))
  const stored = {
    state: { activeMapSlug: 'removed-map', selectedItemIdsByMap: {}, checkedMarkerIds: {} },
    version: 2,
  }
  await page.addInitScript((value) => {
    localStorage.setItem('genshin-map-ui', value)
  }, JSON.stringify(stored))

  await page.goto('./')
  const total = await import('./fixtures').then((m) => m.expectedDefaultMarkerCount())
  await expect(page.getByText(markerTotal(total))).toBeVisible({ timeout: 30_000 })
  await expect(
    switcher(page).getByRole('button', { name: mapName('teyvat'), exact: true }),
  ).toHaveAttribute('aria-current', 'true')
  expect(errors).toEqual([])

  // The store was corrected, not just the view: the Teyvat selection is stored under Teyvat
  const persisted = await page.evaluate(() => localStorage.getItem('genshin-map-ui'))
  expect(JSON.parse(persisted ?? '{}').state.activeMapSlug).toBe('teyvat')
})
