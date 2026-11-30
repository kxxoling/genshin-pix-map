import { areaFloorId, areaGroupId, type Floor, type FloorSet } from '@/data/floors'
import type { Catalog } from '@/data/map-data'
import { useMapUiStore } from '@/state/map-store'

export type ActiveFloor = { area: string; set: FloorSet; floor: Floor }

// The floor the map is showing, when it shows one rather than the surface
export function useActiveFloor(catalog: Catalog | undefined): ActiveFloor | null {
  const area = useMapUiStore((s) => s.activeArea)
  if (!catalog || area === null) return null
  const set = catalog.floorSets.get(areaGroupId(area))
  const floor = set?.floors.find((candidate) => candidate.id === areaFloorId(area))
  return set && floor ? { area, set, floor } : null
}
