import { useMemo } from 'react'
import {
  areaFloorId,
  areaGroupId,
  type Floor,
  type FloorSet,
  floorOverlayRect,
} from '@/data/floors'
import type { Catalog } from '@/data/map-data'
import { resolveSnapshotPath } from '@/data/official-data'
import type { FloorOverlay } from '@/render/floor-overlay'
import { useMapUiStore } from '@/state/map-store'

// `map` is the floor's own map image, where the floor has one
export type ActiveFloor = { area: string; set: FloorSet; floor: Floor; map?: FloorOverlay }

// The floor the map is showing, when it shows one rather than the surface. The result keeps its
// identity across renders: the canvas re-applies the floor's map image on every new one.
export function useActiveFloor(catalog: Catalog | undefined): ActiveFloor | null {
  const area = useMapUiStore((s) => s.activeArea)
  const set = catalog && area !== null ? catalog.floorSets.get(areaGroupId(area)) : undefined
  const floor =
    set && area !== null
      ? set.floors.find((candidate) => candidate.id === areaFloorId(area))
      : undefined
  return useMemo(() => {
    if (!catalog || area === null || !set || !floor) return null
    const def = floor.overlay
    if (!def) return { area, set, floor }
    return {
      area,
      set,
      floor,
      map: {
        url: resolveSnapshotPath(def.file, catalog.slug),
        ...floorOverlayRect(def, catalog.meta.origin),
      },
    }
  }, [catalog, area, set, floor])
}
