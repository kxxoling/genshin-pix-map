import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test as base, expect, type Page } from '@playwright/test'
import { mapDisplayName } from '../../data/map-names'

// Shared E2E fixtures: import test/expect from here, never from @playwright/test directly
export const test = base.extend({})
export { expect }

// Perf sampling contract: perf.spec parks its promise on window.__perfDone
declare global {
  interface Window {
    __perfDone?: Promise<{ frames: number; ms: number }>
  }
}

// ---- Snapshot-derived expectations (auto-follow snapshot updates) ----

const SNAPSHOT_ROOT = resolve(import.meta.dirname, '../../../public/map-data/data')

type SnapshotLabel = { id: number; name: string; children?: SnapshotLabel[] }
type SnapshotPoint = { labelId: number; z?: number }
type SnapshotMap = { id: number; slug: string; name: string }

// The label tree is identical in every map directory
function loadLabels(): SnapshotLabel[] {
  return JSON.parse(
    readFileSync(resolve(SNAPSHOT_ROOT, 'teyvat/labels.json'), 'utf8'),
  ) as SnapshotLabel[]
}

function loadPoints(slug: string): SnapshotPoint[] {
  return JSON.parse(
    readFileSync(resolve(SNAPSHOT_ROOT, slug, 'points.json'), 'utf8'),
  ) as SnapshotPoint[]
}

export function loadMaps(): SnapshotMap[] {
  return JSON.parse(readFileSync(resolve(SNAPSHOT_ROOT, 'maps.json'), 'utf8')) as SnapshotMap[]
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

// Expected count for the default selection (all leaves of the first group) on a map
export function expectedDefaultMarkerCount(slug = 'teyvat'): number {
  const labels = loadLabels()
  const points = loadPoints(slug)
  const first = labels.find((l) => (l.children ?? []).length > 0)
  const ids = new Set(first?.children?.map((c) => c.id) ?? [])
  // Mirror the app: filter out underground-floor points
  return points.filter((p) => ids.has(p.labelId) && !p.z).length
}

// Point count for a label name (leaf names are globally unique)
export function labelPointCount(labelName: string): number {
  const points = loadPoints('teyvat')
  for (const top of loadLabels()) {
    const leaf = (top.children ?? []).find((c) => c.name === labelName)
    if (leaf) {
      return points.filter((p) => p.labelId === leaf.id && !p.z).length
    }
  }
  return 0
}
