import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test as base, expect } from '@playwright/test'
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
