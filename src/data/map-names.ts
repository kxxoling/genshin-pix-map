// Names of the maps as the switcher rail shows them.
// The snapshot only carries their official Chinese names: its API answers in Chinese whatever
// language is asked for. The English names are UI copy then, kept here until the UI moves to
// language dictionaries, and a map without one falls back to its snapshot name.
const MAP_NAMES_EN: Readonly<Partial<Record<string, string>>> = {
  teyvat: 'Teyvat',
  enkanomiya: 'Enkanomiya',
  'chasm-underground': 'The Chasm: Underground Mines',
  'sea-of-bygone-eras': 'Sea of Bygone Eras',
  'ancient-sacred-mountain': 'Ancient Sacred Mountain',
  'temple-of-space': 'Temple of Space',
  frostmoon: 'Frost Moon',
}

export function mapDisplayName(map: { slug: string; name: string }): string {
  return MAP_NAMES_EN[map.slug] ?? map.name
}
