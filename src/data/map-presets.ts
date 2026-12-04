// Quick-jump targets inside Teyvat. Centers come from each region's exclusive point types in
// the snapshot (oculi, regional chests), so they sit on the region rather than on a guess.
// Game coords; the zoom fits the region in a typical viewport.
// Natlan's center uses its chests rather than its oculi: the oculi reach far onto the western
// isles and pulled the view half out to sea.
export type RegionPreset = {
  id: string
  name: string
  center: [number, number]
  zoom: number
}

export const REGION_PRESETS: readonly RegionPreset[] = [
  { id: 'mondstadt', name: 'Mondstadt', center: [2, 140], zoom: -3 },
  { id: 'liyue', name: 'Liyue', center: [-1347, 1720], zoom: -3 },
  { id: 'inazuma', name: 'Inazuma', center: [1955, 6706], zoom: -3 },
  { id: 'sumeru', name: 'Sumeru', center: [-5061, 3373], zoom: -3 },
  { id: 'fontaine', name: 'Fontaine', center: [-4746, -971], zoom: -3 },
  { id: 'natlan', name: 'Natlan', center: [-9900, 3950], zoom: -3 },
  { id: 'nod-krai', name: 'Nod-Krai', center: [-10439, -1514], zoom: -3 },
  { id: 'snezhnaya', name: 'Snezhnaya', center: [-6246, -6962], zoom: -3 },
]

export function findRegionPreset(id: string): RegionPreset | undefined {
  return REGION_PRESETS.find((region) => region.id === id)
}
