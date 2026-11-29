import { mapDisplayName } from '@/data/map-names'
import { useMapsRegistry } from '@/data/official-data'
import { useMapUiStore } from '@/state/map-store'
import { SwitcherRow } from './switcher-row'

// Map switcher rail (right edge, vertically centered): one row per map in the snapshot.
// Picking a map swaps the whole tile source.
export function MapSwitcher() {
  const maps = useMapsRegistry().data
  const activeMapSlug = useMapUiStore((s) => s.activeMapSlug)
  const setActiveMap = useMapUiStore((s) => s.setActiveMap)

  return (
    <nav
      aria-label="Map switcher"
      // As wide as the longest name, within 120–176px; a longer name wraps instead of truncating
      className="absolute top-1/2 right-3 z-10 flex w-auto min-w-30 max-w-44 -translate-y-1/2 flex-col gap-0.5 rounded-lg border border-white/10 bg-neutral-900/85 p-1 backdrop-blur-sm"
    >
      {maps?.map((map) => (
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
