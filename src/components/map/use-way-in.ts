import { useCallback, useMemo } from 'react'
import type { MapCanvasHandle } from '@/components/map/map-canvas'
import type { SelectedMarker } from '@/components/map/use-selected-marker'
import { viewportSize } from '@/components/map/viewport-size'
import { type WayPoint, wayInto } from '@/data/floors'
import type { Catalog } from '@/data/map-data'
import type { OfficialPoint } from '@/data/official-data'
import { boundsOf, fitView, mapInsets } from '@/render/fit-view'
import type { Guide } from '@/render/guide-layer'
import { gameToPixel } from '@/render/official-tiles'
import { useMapUiStore } from '@/state/map-store'

// The way into the floor of a marker, in zoom-0 world px, with the floor itself
export type WayIn = Guide & { area: string }

// The way into the floor of the selected marker: whether the snapshot knows one, whether it is
// on view, and the switch that shows it. Showing it puts the floor on view and flies to where
// the entrance points and the marker are all in sight.
export function useWayIn(
  canvasRef: React.RefObject<MapCanvasHandle | null>,
  catalog: Catalog | undefined,
  selected: SelectedMarker | null,
  pointsById: ReadonlyMap<string, OfficialPoint> | undefined,
): { wayIn: WayIn | undefined; shown: boolean; toggle: () => void } {
  const requested = useMapUiStore((s) => s.wayIn !== null)
  // The entrance points of the map by id. The points on view are only those of the selected
  // types, and a cave mouth is rarely among them
  const entranceById = useMemo(() => {
    const byId = new Map<number, WayPoint>()
    for (const point of catalog?.points ?? []) {
      if (catalog?.entrancePointIds.has(point.id)) {
        byId.set(point.id, point)
      }
    }
    return byId
  }, [catalog])

  const wayIn = useMemo(() => {
    const point = selected && pointsById?.get(selected.id)
    const way = point && catalog && wayInto(point, catalog.floorSets, entranceById)
    if (!catalog || !point || !way) return undefined
    const toWorld = (at: WayPoint) => gameToPixel(catalog.meta, at.x, at.y)
    return {
      area: way.area,
      target: toWorld(point),
      entrances: way.entrances.map(toWorld),
    }
  }, [catalog, selected, pointsById, entranceById])

  const toggle = useCallback(() => {
    const store = useMapUiStore.getState()
    if (store.wayIn !== null) {
      store.setWayIn(null)
      return
    }
    if (!catalog || !selected || !wayIn) return
    // The floor goes on view first: putting it there is what takes a way in away
    store.setActiveArea(wayIn.area)
    store.setWayIn(selected.id)
    const bounds = boundsOf([wayIn.target, ...wayIn.entrances])
    if (!bounds) return
    const viewport = viewportSize()
    canvasRef.current?.flyTo(
      fitView(bounds, viewport, mapInsets(viewport), {
        min: catalog.source.minZoom,
        max: catalog.source.maxZoom,
      }),
    )
  }, [canvasRef, catalog, selected, wayIn])

  // A marker whose type was unticked is no longer selected, whatever the store still says
  return { wayIn, shown: requested && wayIn !== undefined, toggle }
}
