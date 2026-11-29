import { Map as MapIcon, X } from 'lucide-react'
import { mapDisplayName } from '@/data/map-names'
import { REGION_PRESETS } from '@/data/map-presets'
import { useMapsRegistry } from '@/data/official-data'
import { TEYVAT_SLUG, useMapUiStore } from '@/state/map-store'
import { SwitcherRow } from './switcher-row'

// Map switcher rail (right edge, vertically centered): the regions of Teyvat on top, the other
// maps below. A region flies the Teyvat camera; a map swaps the whole tile source. Teyvat has no
// row of its own: its regions are how you get to it.
// Region rows carry no active state: which region the camera is over is not tracked.
// The rail folds to a single button, as the layer panel does: open by default on desktop, folded
// below 768px, where it would cover about a third of the map.
export function MapSwitcher() {
  const maps = useMapsRegistry().data
  const activeMapSlug = useMapUiStore((s) => s.activeMapSlug)
  const setActiveMap = useMapUiStore((s) => s.setActiveMap)
  const goToRegion = useMapUiStore((s) => s.goToRegion)
  const open = useMapUiStore((s) => s.railOpen)
  const setRailOpen = useMapUiStore((s) => s.setRailOpen)

  if (!open) {
    return (
      <button
        type="button"
        aria-label="Show map switcher"
        className="absolute top-1/2 right-3 z-10 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg border border-white/10 bg-neutral-900/90 text-neutral-200 backdrop-blur-sm hover:bg-neutral-800/90"
        onClick={() => setRailOpen(true)}
      >
        <MapIcon className="size-4" />
      </button>
    )
  }

  return (
    <nav
      aria-label="Map switcher"
      className="absolute top-1/2 right-3 z-10 flex w-auto min-w-30 max-w-44 -translate-y-1/2 flex-col overflow-hidden rounded-lg border border-white/10 bg-neutral-900/85 backdrop-blur-sm"
    >
      <div className="flex items-center justify-between border-b border-white/10 py-1 pr-1 pl-2.5">
        <MapIcon className="size-4 text-neutral-300" />
        <button
          type="button"
          aria-label="Hide map switcher"
          className="flex size-5 items-center justify-center rounded text-neutral-400 hover:bg-white/10 hover:text-neutral-100"
          onClick={() => setRailOpen(false)}
        >
          <X className="size-3.5" />
        </button>
      </div>
      {/* As wide as the longest name, within 120–176px; a longer name wraps instead of truncating */}
      <div className="flex flex-col gap-0.5 p-1">
        {REGION_PRESETS.map((region) => (
          <SwitcherRow key={region.id} label={region.name} onSelect={() => goToRegion(region.id)} />
        ))}
        <div className="my-1 border-t border-white/10" />
        {maps
          ?.filter((map) => map.slug !== TEYVAT_SLUG)
          .map((map) => (
            <SwitcherRow
              key={map.slug}
              label={mapDisplayName(map)}
              active={activeMapSlug === map.slug}
              onSelect={() => setActiveMap(map.slug)}
            />
          ))}
      </div>
    </nav>
  )
}
