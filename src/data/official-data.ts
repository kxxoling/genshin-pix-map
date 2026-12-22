import { useQuery } from '@tanstack/react-query'
import type { FloorOverlayDef } from '@/data/floors'
import type { OfficialMeta } from '@/render/official-tiles'

// Data snapshot submodule (public/map-data, frozen per release; upgrading = bump the pointer).
// Relative (no leading slash) so it resolves against the document base — required for
// subpath hosting such as GitHub Pages project sites; safe here since the app is a
// single page with no client-side navigation.
const SNAPSHOT_ROOT = 'map-data/data'

// The label tree is one shared file: every map directory ships an identical copy
const LABELS_SLUG = 'teyvat'

export type MapEntry = {
  id: number
  slug: string
  name: string
}

export type OfficialLabel = {
  id: number
  name: string
  icon: string
  children?: OfficialLabel[]
}

export type OfficialPoint = {
  id: number
  labelId: number
  x: number
  y: number
  /** Depth layer of an underwater point (the official z_level): 1/2/3 = upper/middle/lower */
  z?: number
  /** 0 or absent above ground; 1 a cave, 2 underwater, 3 a waterhole */
  iconSign?: number
  /** The layered location the point belongs to, and the floor of it the point sits on */
  groupId?: number
  floorId?: number
}

// A layered location and its floors as the snapshot defines them (floors.json), top floor first
export type FloorGroupSnapshot = {
  id: number
  name: string
  groundName: string
  /** Where the official map puts the location's entrance marker, in game coords; [0, 0] when it has none */
  entrance?: [number, number]
  floors: {
    id: number
    name: string
    short?: string
    overlay?: FloorOverlayDef
    /** The points that open the floor: what the official entrance guide highlights */
    entrances?: number[]
  }[]
}

export function snapshotBase(slug: string): string {
  return `${SNAPSHOT_ROOT}/${slug}`
}

// The snapshot directories a map's own files live in
const MAP_DIRECTORIES = ['icons/', 'tiles/', 'overlays/']

// Resolve snapshot-relative asset paths (icons/..., tiles/..., overlays/...) against a map directory
export function resolveSnapshotPath(path: string, slug: string): string {
  if (MAP_DIRECTORIES.some((directory) => path.startsWith(directory))) {
    return `${snapshotBase(slug)}/${path}`
  }
  return path
}

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(path)
  if (!res.ok) throw new Error(`snapshot ${path} failed to load: HTTP ${res.status}`)
  return (await res.json()) as T
}

// Snapshots ship with the code and never change -> Infinity staleTime
export function useMapsRegistry() {
  return useQuery({
    queryKey: ['official', 'maps'],
    queryFn: () => fetchJson<MapEntry[]>(`${SNAPSHOT_ROOT}/maps.json`),
    staleTime: Infinity,
  })
}

export function useOfficialMeta(slug: string) {
  return useQuery({
    queryKey: ['official', slug, 'meta'],
    queryFn: () => fetchJson<OfficialMeta>(`${snapshotBase(slug)}/meta.json`),
    staleTime: Infinity,
  })
}

// Shared by all maps (identical file in every directory)
export function useOfficialLabels() {
  return useQuery({
    queryKey: ['official', LABELS_SLUG, 'labels'],
    queryFn: () => fetchJson<OfficialLabel[]>(`${snapshotBase(LABELS_SLUG)}/labels.json`),
    staleTime: Infinity,
  })
}

export function useOfficialPoints(slug: string) {
  return useQuery({
    queryKey: ['official', slug, 'points'],
    queryFn: () => fetchJson<OfficialPoint[]>(`${snapshotBase(slug)}/points.json`),
    staleTime: Infinity,
  })
}

// The floor definitions of a map, or null when the snapshot has none (it predates floors.json, or
// the map has no layered locations): the floors are then inferred from the points alone.
export function useFloorGroups(slug: string) {
  return useQuery({
    queryKey: ['official', slug, 'floors'],
    queryFn: async () => {
      const res = await fetch(`${snapshotBase(slug)}/floors.json`)
      if (res.status === 404 || !res.headers.get('content-type')?.includes('json')) {
        return null
      }
      if (!res.ok) throw new Error(`snapshot floors.json failed to load: HTTP ${res.status}`)
      const defs = (await res.json()) as FloorGroupSnapshot[]
      return defs.length > 0 ? defs : null
    },
    staleTime: Infinity,
  })
}
