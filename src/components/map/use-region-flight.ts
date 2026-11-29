import { useEffect } from 'react'
import type { MapCanvasHandle } from '@/components/map/map-canvas'
import type { Catalog } from '@/data/map-data'
import { findRegionPreset } from '@/data/map-presets'
import { gameToPixel } from '@/render/official-tiles'
import { TEYVAT_SLUG, useMapUiStore } from '@/state/map-store'

// Plays the region picked from the switcher. Picking a region stores its id and switches to
// Teyvat; this hook turns the stored id into a flight. Subscribing to the stored id (not to the
// catalog) is what makes a pick work while already on Teyvat, where nothing else changes.
// The canvas queues a flight issued before its renderer finished initializing, so a region
// picked from another map (which rebuilds the canvas) still lands once Teyvat is up.
export function useRegionFlight(
  canvasRef: React.RefObject<MapCanvasHandle | null>,
  teyvat: Catalog | undefined,
): void {
  const pendingRegionId = useMapUiStore((s) => s.pendingRegionId)
  const onTeyvat = useMapUiStore((s) => s.activeMapSlug === TEYVAT_SLUG)

  useEffect(() => {
    if (pendingRegionId === null || !onTeyvat || !teyvat) return
    const region = findRegionPreset(pendingRegionId)
    // Unknown ids are dropped rather than left pending forever
    useMapUiStore.getState().consumePendingRegion()
    if (!region) return
    const center = gameToPixel(teyvat.meta, region.center[0], region.center[1])
    canvasRef.current?.flyTo({ x: center.x, y: center.y, zoom: region.zoom })
  }, [canvasRef, pendingRegionId, onTeyvat, teyvat])
}
