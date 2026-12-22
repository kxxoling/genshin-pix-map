import { mapDisplayName } from '@/data/map-names'

describe('map display names', () => {
  test('a map with an English name is shown under it', () => {
    expect(mapDisplayName({ slug: 'teyvat', name: '提瓦特大地图' })).toBe('Teyvat')
    expect(mapDisplayName({ slug: 'chasm-underground', name: '层岩巨渊·地下矿区' })).toBe(
      'The Chasm: Underground Mines',
    )
  })

  test('a map without one falls back to its snapshot name', () => {
    expect(mapDisplayName({ slug: 'golden-apple-archipelago', name: '金苹果群岛' })).toBe(
      '金苹果群岛',
    )
  })

  test('no two maps share a name: the rail could not tell them apart', () => {
    const maps = [
      'teyvat',
      'enkanomiya',
      'chasm-underground',
      'sea-of-bygone-eras',
      'ancient-sacred-mountain',
      'temple-of-space',
      'frostmoon',
    ].map((slug) => mapDisplayName({ slug, name: slug }))
    expect(new Set(maps).size).toBe(maps.length)
  })
})
