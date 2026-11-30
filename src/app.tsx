import { useCallback, useEffect, useMemo, useRef } from 'react'
import { ActiveAreaPill } from '@/components/map/active-area-pill'
import { isDefaultSelectionNeeded, LayerPanel } from '@/components/map/layer-panel'
import { MapCanvas, type MapCanvasHandle } from '@/components/map/map-canvas'
import { MapHud } from '@/components/map/map-hud'
import { MapSwitcher } from '@/components/map/map-switcher'
import { MarkerPanel } from '@/components/map/marker-panel'
import { useActiveFloor } from '@/components/map/use-active-floor'
import { useActiveMap } from '@/components/map/use-active-map'
import { useRegionFlight } from '@/components/map/use-region-flight'
import { useSelectedMarker } from '@/components/map/use-selected-marker'
import type { Area } from '@/data/floors'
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
  const activeArea = useMapUiStore((s) => s.activeArea)
  const setStats = useMapUiStore((s) => s.setStats)
  const selectedLabelIds = useMapUiStore((s) => s.selectedItemIdsByMap[slug]) ?? NO_IDS

  const { markers, atlas, pointsById } = useSelectedMarkers(catalog, selectedLabelIds)
  const selected = useSelectedMarker(catalog, pointsById)
  const activeFloor = useActiveFloor(catalog)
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
  // A tap selects; collecting is a deliberate act in the marker's panel, not a side effect of
  // having looked at it. A teleport point also switches the map to the area it is in, as tapping
  // one does in the game: the floor it sits on where it has one, the surface otherwise.
  const handleMarkerTap = useCallback(
    (marker: MapMarker | undefined) => {
      const store = useMapUiStore.getState()
      store.setSelectedMarker(marker?.id ?? null)
      const point = marker && pointsById?.get(marker.id)
      if (marker && point && catalog?.teleportLabelIds.has(point.labelId)) {
        store.setActiveArea(point.iconSign && marker.area ? marker.area : null)
      }
    },
    [catalog, pointsById],
  )
  const handleDeselect = useCallback(() => {
    useMapUiStore.getState().setSelectedMarker(null)
  }, [])
  // Floor buttons, wherever they are: put the picked floor on view, or the surface
  const showArea = useCallback((area: Area) => {
    useMapUiStore.getState().setActiveArea(area)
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
        activeArea={activeArea}
        floorOverlay={activeFloor?.map}
        initialView={initialView}
        onStats={handleStats}
        onMarkerTap={handleMarkerTap}
      />
      <LayerPanel key={`layers-${slug}`} catalog={catalog} selectedLabelIds={selectedLabelIds} />
      <MapSwitcher />
      {activeFloor ? (
        <ActiveAreaPill
          active={activeFloor}
          onPickFloor={showArea}
          onSurface={() => showArea(null)}
        />
      ) : null}
      {selected ? (
        <MarkerPanel
          name={selected.name}
          icon={selected.icon}
          level={selected.level}
          collectible={selected.collectible}
          checked={checkedMarkerIds[selected.id] === true}
          onCheckedChange={() => useMapUiStore.getState().toggleMarkerCheck(selected.id)}
          onPickFloor={showArea}
          onClose={handleDeselect}
        />
      ) : null}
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
