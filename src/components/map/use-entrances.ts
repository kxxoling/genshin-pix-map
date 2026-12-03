import { useMemo } from 'react'
import type { Catalog } from '@/data/map-data'
import type { EntranceMarker } from '@/render/entrance-layer'
import { gameToPixel } from '@/render/official-tiles'

const NONE: readonly EntranceMarker[] = []

// The entrance markers of a map: one for every layered location the snapshot gives an entrance
// to. Stable for as long as the catalog is, so the canvas re-applies it only when it changes
export function useEntrances(catalog: Catalog | undefined): readonly EntranceMarker[] {
  return useMemo(() => {
    if (!catalog) return NONE
    const markers: EntranceMarker[] = []
    for (const location of catalog.floorSets.values()) {
      if (!location.entrance) continue
      const at = gameToPixel(catalog.meta, location.entrance.x, location.entrance.y)
      markers.push({ groupId: location.groupId, x: at.x, y: at.y })
    }
    return markers
  }, [catalog])
}
