import { useCallback, useEffect, useMemo, useRef } from 'react'
import { isDefaultSelectionNeeded, LayerPanel } from '@/components/map/layer-panel'
import { MapCanvas, type MapCanvasHandle } from '@/components/map/map-canvas'
import { MapHud } from '@/components/map/map-hud'
import { MapSwitcher } from '@/components/map/map-switcher'
import { useActiveMap } from '@/components/map/use-active-map'
import { useRegionFlight } from '@/components/map/use-region-flight'
import { type Catalog, useOfficialCatalog, useSelectedMarkers } from '@/data/map-data'
import type { MapStats } from '@/render/map-renderer'
import { homeView } from '@/render/official-tiles'
import type { MapMarker } from '@/render/types'
import { useMapUiStore } from '@/state/map-store'

export function App() {
  return <MapScene />
}

function MapScene() {
  const { maps, slug } = useActiveMap()
  const { data: catalog, isPending, error } = useOfficialCatalog(slug)
  const checkedMarkerIds = useMapUiStore((s) => s.checkedMarkerIds)
  const setStats = useMapUiStore((s) => s.setStats)
  const selectedLabelIds = useMapUiStore((s) => s.selectedItemIdsByMap[slug]) ?? NO_IDS

  const { markers, atlas } = useSelectedMarkers(catalog, selectedLabelIds)
  useDefaultSelection(catalog, slug)

  const checkedIds = useMemo(() => new Set(Object.keys(checkedMarkerIds)), [checkedMarkerIds])
  const canvasRef = useRef<MapCanvasHandle>(null)
  // Opening a map shows it whole (small maps fit; Teyvat stops at its min zoom)
  const initialView = useMemo(
    () => (catalog ? homeView(catalog.meta, viewportSize()) : undefined),
    [catalog],
  )
  useRegionFlight(canvasRef, catalog)

  const handleStats = useCallback((stats: MapStats) => setStats(stats), [setStats])
  // Tap marker = toggle collected (persisted) + show selection in the HUD
  const handleMarkerTap = useCallback((marker: MapMarker | undefined) => {
    const store = useMapUiStore.getState()
    store.setSelectedMarker(marker?.id ?? null)
    if (marker) {
      store.toggleMarkerCheck(marker.id)
    }
  }, [])

  if (maps.isPending || isPending) {
    return <StatusOverlay text="Loading map data…" />
  }
  const loadError = maps.error ?? error
  if (loadError || !catalog) {
    return (
      <StatusOverlay
        text={`Failed to load map data: ${loadError instanceof Error ? loadError.message : String(loadError)}`}
        retry
      />
    )
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#10141f]">
      <MapCanvas
        key={`canvas-${slug}`}
        handleRef={canvasRef}
        source={catalog.source}
        markers={markers}
        atlas={atlas}
        checkedIds={checkedIds}
        initialView={initialView}
        onStats={handleStats}
        onMarkerTap={handleMarkerTap}
      />
      <LayerPanel key={`layers-${slug}`} catalog={catalog} selectedLabelIds={selectedLabelIds} />
      <MapSwitcher />
      {/* The debug HUD is dev-only */}
      {import.meta.env.DEV ? <MapHud /> : null}
    </div>
  )
}

const NO_IDS: number[] = []

// The map fills the viewport, so the window size is the container size
function viewportSize() {
  return { width: window.innerWidth, height: window.innerHeight }
}

// A map with no recorded selection gets the first group; an emptied selection is the user's choice
function useDefaultSelection(catalog: Catalog | undefined, slug: string) {
  const byMap = useMapUiStore((s) => s.selectedItemIdsByMap)
  useEffect(() => {
    if (catalog && isDefaultSelectionNeeded(byMap, slug)) {
      const first = catalog.groups[0]
      if (first && first.items.length > 0) {
        useMapUiStore.getState().setItemSelection(first.items.map((i) => i.id))
      }
    }
  }, [catalog, byMap, slug])
}

function StatusOverlay({ text, retry }: { text: string; retry?: boolean }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 bg-[#10141f] text-neutral-200">
      <p className="text-sm">{text}</p>
      {retry ? (
        <button
          type="button"
          className="rounded-md bg-sky-600 px-4 py-1.5 text-sm text-white hover:bg-sky-500"
          onClick={() => globalThis.location.reload()}
        >
          Retry
        </button>
      ) : (
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-neutral-600 border-t-sky-400" />
      )}
    </div>
  )
}
