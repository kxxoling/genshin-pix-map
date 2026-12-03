import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Area } from '@/data/floors'
import type { MapStats } from '@/render/map-renderer'

// The main world map; every other map is a separate tile pyramid
export const TEYVAT_SLUG = 'teyvat'

type MapUiState = {
  // Runtime mirrors (not persisted)
  stats: MapStats | null
  selectedMarkerId: string | null
  // Region picked from another map: Teyvat opens, then flies there once its renderer is ready
  pendingRegionId: string | null
  // The area on view: the surface (null) or one floor of a layered location. Where the user is
  // looking right now: it is left behind with the map or the region they leave
  activeArea: Area
  // The selected marker whose way in is shown, where one is shown. Like the area, it says where
  // the user is looking: it is left behind with the marker, the area, the map or the region
  // they leave
  wayIn: string | null
  // Whether the switcher rail is unfolded. Kept here rather than in the rail itself: switching
  // to a map that is not loaded yet swaps the whole scene for a loading screen, and a value
  // local to the rail would reset with it
  railOpen: boolean
  // Persisted: active map, per-map layer selection and collected checks
  activeMapSlug: string
  selectedItemIdsByMap: Record<string, number[]>
  checkedMarkerIds: Record<string, true>
  setStats: (stats: MapStats) => void
  setSelectedMarker: (id: string | null) => void
  setActiveArea: (area: Area) => void
  setWayIn: (markerId: string | null) => void
  setActiveMap: (slug: string) => void
  goToRegion: (regionId: string) => void
  consumePendingRegion: () => string | null
  toggleItem: (itemId: number) => void
  toggleMarkerCheck: (markerId: string) => void
  setItemSelection: (ids: number[]) => void
  setRailOpen: (open: boolean) => void
}

// The rail starts open on a desktop screen and folded below 768px, where it would cover about a
// third of the map; the layer panel opens by the same threshold
const RAIL_OPEN_AT_START = typeof window !== 'undefined' && window.innerWidth >= 768

// The layer selection belongs to the active map: maps share label ids but differ wildly in
// which types they contain, so a selection carried across would show empty or missing rows
function withSelection(state: MapUiState, ids: number[]): Partial<MapUiState> {
  return {
    selectedItemIdsByMap: { ...state.selectedItemIdsByMap, [state.activeMapSlug]: ids },
  }
}

export const MAP_UI_VERSION = 2

// v1 kept one selection for the only map there was (Teyvat); v2 keys it by map slug
export function migrateMapUiState(persisted: unknown, version: number): Record<string, unknown> {
  const state = (persisted ?? {}) as Record<string, unknown>
  if (version < 2) {
    const legacy = state.selectedItemIds
    return {
      ...state,
      activeMapSlug: TEYVAT_SLUG,
      selectedItemIdsByMap: {
        [TEYVAT_SLUG]: Array.isArray(legacy) ? (legacy as number[]) : [],
      },
    }
  }
  return state
}

// React-side mirror of map state; the render core is imperative, React subscribes to slices
// persist keeps only user state (active map/selection/checks); runtime mirrors like stats stay in memory
export const useMapUiStore = create<MapUiState>()(
  persist(
    (set, get) => ({
      stats: null,
      selectedMarkerId: null,
      pendingRegionId: null,
      activeArea: null,
      wayIn: null,
      railOpen: RAIL_OPEN_AT_START,
      activeMapSlug: TEYVAT_SLUG,
      selectedItemIdsByMap: {},
      checkedMarkerIds: {},
      setStats: (stats) => set({ stats }),
      // Tapping the marker that is selected already leaves the way in to it
      setSelectedMarker: (selectedMarkerId) =>
        set((s) =>
          s.selectedMarkerId === selectedMarkerId ? {} : { selectedMarkerId, wayIn: null },
        ),
      setActiveArea: (activeArea) =>
        set((s) => (s.activeArea === activeArea ? {} : { activeArea, wayIn: null })),
      setWayIn: (wayIn) => set({ wayIn }),
      setActiveMap: (activeMapSlug) =>
        set((s) => {
          if (s.activeMapSlug === activeMapSlug) return {}
          // Leaving a map shows the surface of the next one; leaving Teyvat also abandons a
          // pending region so it cannot fire on another map
          return {
            activeMapSlug,
            selectedMarkerId: null,
            activeArea: null,
            wayIn: null,
            pendingRegionId: activeMapSlug === TEYVAT_SLUG ? s.pendingRegionId : null,
          }
        }),
      // Jump to a Teyvat region: fly right away when already there, otherwise switch first and
      // let the Teyvat renderer pick the region up once it is ready. Regions are on the surface.
      goToRegion: (regionId) =>
        set({
          pendingRegionId: regionId,
          activeMapSlug: TEYVAT_SLUG,
          selectedMarkerId: null,
          activeArea: null,
          wayIn: null,
        }),
      // Hands the pending region over exactly once
      consumePendingRegion: () => {
        const id = get().pendingRegionId
        if (id !== null) set({ pendingRegionId: null })
        return id
      },
      toggleItem: (itemId) =>
        set((s) => {
          const current = s.selectedItemIdsByMap[s.activeMapSlug] ?? []
          return withSelection(
            s,
            current.includes(itemId) ? current.filter((id) => id !== itemId) : [...current, itemId],
          )
        }),
      toggleMarkerCheck: (markerId) =>
        set((s) => {
          const next = { ...s.checkedMarkerIds }
          if (next[markerId]) {
            delete next[markerId]
          } else {
            next[markerId] = true
          }
          return { checkedMarkerIds: next }
        }),
      setItemSelection: (ids) => set((s) => withSelection(s, ids)),
      setRailOpen: (railOpen) => set({ railOpen }),
    }),
    {
      name: 'genshin-map-ui',
      version: MAP_UI_VERSION,
      migrate: migrateMapUiState,
      partialize: (s) => ({
        activeMapSlug: s.activeMapSlug,
        selectedItemIdsByMap: s.selectedItemIdsByMap,
        checkedMarkerIds: s.checkedMarkerIds,
      }),
    },
  ),
)
