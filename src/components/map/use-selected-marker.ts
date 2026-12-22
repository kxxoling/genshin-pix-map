import { useMemo } from 'react'
import { type Level, levelOf } from '@/data/floors'
import type { Catalog } from '@/data/map-data'
import { type OfficialPoint, resolveSnapshotPath } from '@/data/official-data'
import { useMapUiStore } from '@/state/map-store'

export type SelectedMarker = {
  id: string
  name: string
  icon: string
  level: Level
  // Whether "collected" means anything for it: true of everything but teleport points
  collectible: boolean
}

// What there is to say about the selected marker. Nothing once its type is unticked, or the
// map is left: the marker is then no longer on screen to be selected.
export function useSelectedMarker(
  catalog: Catalog | undefined,
  pointsById: ReadonlyMap<string, OfficialPoint> | undefined,
): SelectedMarker | null {
  const selectedMarkerId = useMapUiStore((s) => s.selectedMarkerId)
  return useMemo(() => {
    if (!catalog || !pointsById || !selectedMarkerId) return null
    const point = pointsById.get(selectedMarkerId)
    if (!point) return null
    const item = catalog.itemByLabel.get(point.labelId)
    return {
      id: selectedMarkerId,
      name: item?.name ?? '',
      icon: item ? resolveSnapshotPath(item.icon, catalog.slug) : '',
      level: levelOf(point, catalog.floorSets),
      collectible: !catalog.teleportLabelIds.has(point.labelId),
    }
  }, [catalog, pointsById, selectedMarkerId])
}
