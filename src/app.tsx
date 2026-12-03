import { useCallback, useEffect, useMemo, useRef } from 'react'
import { ActiveAreaPill } from '@/components/map/active-area-pill'
import { isDefaultSelectionNeeded, LayerPanel } from '@/components/map/layer-panel'
import { MapCanvas, type MapCanvasHandle } from '@/components/map/map-canvas'
import { MapHud } from '@/components/map/map-hud'
import { MapSwitcher } from '@/components/map/map-switcher'
import { MarkerPanel } from '@/components/map/marker-panel'
import { useActiveFloor } from '@/components/map/use-active-floor'
import { useActiveMap } from '@/components/map/use-active-map'
import { useEntrances } from '@/components/map/use-entrances'
import { useMapTaps } from '@/components/map/use-map-taps'
import { useRegionFlight } from '@/components/map/use-region-flight'
import { useSelectedMarker } from '@/components/map/use-selected-marker'
import { useWayIn } from '@/components/map/use-way-in'
import { viewportSize } from '@/components/map/viewport-size'
import type { Area } from '@/data/floors'
import { type Catalog, useOfficialCatalog, useSelectedMarkers } from '@/data/map-data'
import type { MapStats } from '@/render/map-renderer'
import { homeView } from '@/render/official-tiles'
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
  // Which tap selects, and which one switches the area on view
  const { onMarkerTap, onEntranceTap } = useMapTaps(catalog, pointsById)
  const entrances = useEntrances(catalog)
  // The way into the selected marker's floor
  const {
    wayIn,
    shown: wayInShown,
    toggle: toggleWayIn,
  } = useWayIn(canvasRef, catalog, selected, pointsById)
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
        entrances={entrances}
        guide={wayInShown ? wayIn : undefined}
        initialView={initialView}
        onStats={handleStats}
        onMarkerTap={onMarkerTap}
        onEntranceTap={onEntranceTap}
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
          wayIn={wayIn ? { shown: wayInShown, onToggle: toggleWayIn } : undefined}
          onClose={handleDeselect}
        />
      ) : null}
      {/* The debug HUD is dev-only */}
      {import.meta.env.DEV ? <MapHud /> : null}
    </div>
  )
}

const NO_IDS: number[] = []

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
