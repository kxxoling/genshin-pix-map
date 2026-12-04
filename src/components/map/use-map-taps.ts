import { useCallback } from 'react'
import { areaAfterEntranceTap, areaAfterTap } from '@/data/floors'
import type { Catalog } from '@/data/map-data'
import type { OfficialPoint } from '@/data/official-data'
import type { MapMarker } from '@/render/types'
import { useMapUiStore } from '@/state/map-store'

// Which tap takes the map where. A tap selects; collecting is a deliberate act in the marker's
// panel, not a side effect of having looked at it. Teleport points and entrances also switch the
// area on view, as tapping one does in the game; the rules themselves live with the floors.
export function useMapTaps(
  catalog: Catalog | undefined,
  pointsById: ReadonlyMap<string, OfficialPoint> | undefined,
) {
  const onMarkerTap = useCallback(
    (marker: MapMarker | undefined) => {
      const store = useMapUiStore.getState()
      store.setSelectedMarker(marker?.id ?? null)
      const point = marker && pointsById?.get(marker.id)
      if (!marker || !point || !catalog) return
      const next = areaAfterTap(
        {
          underground: marker.underground,
          ...(marker.area ? { area: marker.area } : {}),
          entrance: catalog.entrancePointIds.has(point.id),
          teleport: catalog.teleportLabelIds.has(point.labelId),
        },
        store.activeArea,
      )
      if (next !== undefined) {
        store.setActiveArea(next)
      }
    },
    [catalog, pointsById],
  )

  // The entrance marker of a location leads down into it, and back up from inside it
  const onEntranceTap = useCallback(
    (groupId: number) => {
      const store = useMapUiStore.getState()
      const location = catalog?.floorSets.get(groupId)
      if (location) {
        store.setActiveArea(areaAfterEntranceTap(location, store.activeArea))
      }
    },
    [catalog],
  )

  return { onMarkerTap, onEntranceTap }
}
