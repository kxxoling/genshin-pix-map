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

// HUD text for the marker total (dev-only HUD). The lookahead stops a total from matching a
// longer one that starts with the same digits (824 must not match 8240).
export const markerTotal = (total: number) => new RegExp(`markers \\d+ / ${total}(?!\\d)`)

// ---- Snapshot-derived expectations (auto-follow snapshot updates) ----

const SNAPSHOT_ROOT = resolve(import.meta.dirname, '../../../public/map-data/data')

type SnapshotLabel = { id: number; name: string; children?: SnapshotLabel[] }
export type SnapshotPoint = { labelId: number; z?: number; iconSign?: number }
type SnapshotMap = { id: number; slug: string; name: string }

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
