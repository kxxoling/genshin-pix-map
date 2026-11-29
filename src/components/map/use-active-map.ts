import { useEffect } from 'react'
import { useMapsRegistry } from '@/data/official-data'
import { TEYVAT_SLUG, useMapUiStore } from '@/state/map-store'

// Resolves which map is on screen. A persisted slug the snapshot no longer ships resolves to
// the main map instead of a broken path, and the store is corrected to match: per-map writes
// key off the store's slug, so a screen and a store that disagree would send them astray.
export function useActiveMap() {
  const maps = useMapsRegistry()
  const persistedSlug = useMapUiStore((s) => s.activeMapSlug)
  const known = maps.data?.some((m) => m.slug === persistedSlug) ?? false

  useEffect(() => {
    if (maps.data && !known) {
      useMapUiStore.getState().setActiveMap(TEYVAT_SLUG)
    }
  }, [maps.data, known])

  return { maps, slug: known ? persistedSlug : TEYVAT_SLUG }
}
