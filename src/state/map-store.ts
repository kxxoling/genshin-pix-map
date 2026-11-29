import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { MapStats } from '@/render/map-renderer'

// The main world map; every other map is a separate tile pyramid
export const TEYVAT_SLUG = 'teyvat'

type MapUiState = {
  // Runtime mirrors (not persisted)
  stats: MapStats | null
  selectedMarkerId: string | null
  // Persisted: active map, per-map layer selection and collected checks
  activeMapSlug: string
  selectedItemIdsByMap: Record<string, number[]>
  checkedMarkerIds: Record<string, true>
  setStats: (stats: MapStats) => void
  setSelectedMarker: (id: string | null) => void
  setActiveMap: (slug: string) => void
  toggleItem: (itemId: number) => void
  toggleMarkerCheck: (markerId: string) => void
  setItemSelection: (ids: number[]) => void
}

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
    (set) => ({
      stats: null,
      selectedMarkerId: null,
      activeMapSlug: TEYVAT_SLUG,
      selectedItemIdsByMap: {},
      checkedMarkerIds: {},
      setStats: (stats) => set({ stats }),
      setSelectedMarker: (selectedMarkerId) => set({ selectedMarkerId }),
      setActiveMap: (activeMapSlug) =>
        set((s) =>
          s.activeMapSlug === activeMapSlug ? {} : { activeMapSlug, selectedMarkerId: null },
        ),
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
