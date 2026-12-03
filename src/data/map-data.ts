import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import {
  buildFloorSets,
  type FloorSet,
  floorArea,
  isUnderground,
  TELEPORT_GROUP_ID,
} from '@/data/floors'
import {
  type FloorGroupSnapshot,
  type OfficialLabel,
  type OfficialPoint,
  resolveSnapshotPath,
  useFloorGroups,
  useOfficialLabels,
  useOfficialMeta,
  useOfficialPoints,
} from '@/data/official-data'
import { buildIconAtlas } from '@/render/icon-atlas'
import { createOfficialTileSource } from '@/render/official-tile-source'
import { gameToPixel, type OfficialMeta } from '@/render/official-tiles'
import type { MapMarker, TileSource } from '@/render/types'

export type CatalogItem = {
  id: number
  name: string
  icon: string
  count: number
}

export type CatalogGroup = {
  id: number
  name: string
  items: CatalogItem[]
}

export type Catalog = {
  slug: string
  meta: OfficialMeta
  source: TileSource
  groups: CatalogGroup[]
  points: OfficialPoint[]
  /** Point types by label id, across every group */
  itemByLabel: ReadonlyMap<number, CatalogItem>
  /** The floors of every layered location on the map, by location id */
  floorSets: ReadonlyMap<number, FloorSet>
  /** The points that open a floor of a layered location, wherever the snapshot names them */
  entrancePointIds: ReadonlySet<number>
  /** The point types that are teleport points (传送点): tapping one switches the area on view */
  teleportLabelIds: ReadonlySet<number>
}

// Catalog: meta + label tree (with counts) + raw points + floors for one map; all from the local
// snapshot, filtering derived client-side
export function useOfficialCatalog(slug: string) {
  const meta = useOfficialMeta(slug)
  const labels = useOfficialLabels()
  const points = useOfficialPoints(slug)
  const floors = useFloorGroups(slug)

  const isPending = meta.isPending || labels.isPending || points.isPending || floors.isPending
  const error = meta.error ?? labels.error ?? points.error ?? floors.error

  // Memoized: catalog.source is a renderer lifecycle dep and must keep a stable identity.
  // The floor definitions count as loaded when the snapshot has none (data is null): the floors
  // are then inferred from the points.
  const data = useMemo(
    () =>
      meta.data && labels.data && points.data && floors.isSuccess
        ? buildCatalog(slug, meta.data, labels.data, points.data, floors.data)
        : undefined,
    [meta.data, labels.data, points.data, floors.isSuccess, floors.data, slug],
  )

  return { data, isPending, error }
}

function buildCatalog(
  slug: string,
  meta: OfficialMeta,
  labels: OfficialLabel[],
  points: OfficialPoint[],
  floorDefs: FloorGroupSnapshot[] | null,
): Catalog {
  const countByLabel = new Map<number, number>()
  for (const p of points) {
    countByLabel.set(p.labelId, (countByLabel.get(p.labelId) ?? 0) + 1)
  }
  const groups: CatalogGroup[] = []
  const itemByLabel = new Map<number, CatalogItem>()
  const teleportLabelIds = new Set<number>()
  for (const top of labels) {
    if (top.id === TELEPORT_GROUP_ID) {
      for (const leaf of top.children ?? []) {
        teleportLabelIds.add(leaf.id)
      }
    }
    const items = (top.children ?? [])
      .map((leaf) => ({
        id: leaf.id,
        name: leaf.name,
        icon: leaf.icon,
        count: countByLabel.get(leaf.id) ?? 0,
      }))
      .filter((item) => item.count > 0)
    if (items.length > 0) {
      groups.push({ id: top.id, name: top.name, items })
      for (const item of items) {
        itemByLabel.set(item.id, item)
      }
    }
  }
  const floorSets = buildFloorSets(points, floorDefs)
  const entrancePointIds = new Set<number>()
  for (const set of floorSets.values()) {
    for (const floor of set.floors) {
      for (const id of floor.entrances) {
        entrancePointIds.add(id)
      }
    }
  }
  return {
    slug,
    meta,
    source: createOfficialTileSource(meta, slug),
    groups,
    points,
    itemByLabel,
    floorSets,
    entrancePointIds,
    teleportLabelIds,
  }
}

// The markers of the selected types, on every level: filtering and conversion are sync; the icon
// atlas builds async (kind = atlas frame index). The points come back by marker id for whatever
// has to be said about the marker the user picked.
export function useSelectedMarkers(catalog: Catalog | undefined, selectedLabelIds: number[]) {
  const key = useMemo(
    () => [...selectedLabelIds].sort((a, b) => a - b).join(','),
    [selectedLabelIds],
  )

  const atlasQuery = useQuery({
    queryKey: ['official', catalog?.slug ?? 'none', 'atlas', key],
    queryFn: async () => {
      if (!catalog) throw new Error('catalog not ready')
      const icons = selectedLabelIds
        .map((id) => resolveSnapshotPath(catalog.itemByLabel.get(id)?.icon ?? '', catalog.slug))
        .filter(Boolean)
      const iconUrls = [...new Set(icons)]
      const { atlas, kindByUrl } = await buildIconAtlas(iconUrls)
      const kindByLabel = new Map(
        selectedLabelIds.map((id) => {
          const icon = resolveSnapshotPath(catalog.itemByLabel.get(id)?.icon ?? '', catalog.slug)
          return [id, kindByUrl.get(icon) ?? 0]
        }),
      )
      return { atlas, kindByLabel }
    },
    enabled: catalog !== undefined && selectedLabelIds.length > 0,
    staleTime: Infinity,
    gcTime: 30 * 60 * 1000,
    placeholderData: (prev) => prev,
  })

  const selected = useMemo(() => {
    if (!catalog) return undefined
    const idSet = new Set(selectedLabelIds)
    const pointsById = new Map<string, OfficialPoint>()
    for (const p of catalog.points) {
      if (idSet.has(p.labelId)) {
        pointsById.set(`off-${p.id}`, p)
      }
    }
    return pointsById
  }, [catalog, selectedLabelIds])

  const markers = useMemo<MapMarker[]>(() => {
    if (!catalog || !atlasQuery.data || !selected) return []
    const { kindByLabel } = atlasQuery.data
    return [...selected].map(([id, p]) => {
      const pixel = gameToPixel(catalog.meta, p.x, p.y)
      return {
        id,
        kind: kindByLabel.get(p.labelId) ?? 0,
        x: pixel.x,
        y: pixel.y,
        underground: isUnderground(p),
        ...(p.groupId !== undefined && p.floorId !== undefined
          ? { area: floorArea(p.groupId, p.floorId) }
          : {}),
      }
    })
  }, [catalog, selected, atlasQuery.data])

  return { markers, atlas: atlasQuery.data?.atlas, pointsById: selected }
}
