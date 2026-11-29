import { mapDisplayName } from '@/data/map-names'
import { REGION_PRESETS } from '@/data/map-presets'
import { useMapsRegistry } from '@/data/official-data'
import { TEYVAT_SLUG, useMapUiStore } from '@/state/map-store'
import { SwitcherRow } from './switcher-row'

// Map switcher rail (right edge, vertically centered): the regions of Teyvat on top, the other
// maps below. A region flies the Teyvat camera; a map swaps the whole tile source. Teyvat has no
// row of its own: its regions are how you get to it.
// Region rows carry no active state: which region the camera is over is not tracked.
export function MapSwitcher() {
  const maps = useMapsRegistry().data
  const activeMapSlug = useMapUiStore((s) => s.activeMapSlug)
  const setActiveMap = useMapUiStore((s) => s.setActiveMap)
  const goToRegion = useMapUiStore((s) => s.goToRegion)

  return (
    <nav
      aria-label="Map switcher"
      // As wide as the longest name, within 120–176px; a longer name wraps instead of truncating
      className="absolute top-1/2 right-3 z-10 flex w-auto min-w-30 max-w-44 -translate-y-1/2 flex-col gap-0.5 rounded-lg border border-white/10 bg-neutral-900/85 p-1 backdrop-blur-sm"
    >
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
    </nav>
  )
}
