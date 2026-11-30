import { resolveSnapshotPath } from '@/data/official-data'

describe('resolveSnapshotPath', () => {
  test('prefixes snapshot-relative icon paths with the map directory', () => {
    expect(resolveSnapshotPath('icons/abc.webp', 'teyvat')).toBe(
      'map-data/data/teyvat/icons/abc.webp',
    )
    expect(resolveSnapshotPath('icons/abc.webp', 'enkanomiya')).toBe(
      'map-data/data/enkanomiya/icons/abc.webp',
    )
  })

  test('prefixes snapshot-relative tile paths with the map directory', () => {
    expect(resolveSnapshotPath('tiles/23_8_N2.webp', 'frostmoon')).toBe(
      'map-data/data/frostmoon/tiles/23_8_N2.webp',
    )
  })

  test('prefixes snapshot-relative floor map paths with the map directory', () => {
    expect(resolveSnapshotPath('overlays/112.png', 'teyvat')).toBe(
      'map-data/data/teyvat/overlays/112.png',
    )
  })

  test('passes absolute paths through unchanged', () => {
    expect(resolveSnapshotPath('/anything/else.webp', 'teyvat')).toBe('/anything/else.webp')
  })

  test('passes absolute CDN URLs through unchanged', () => {
    expect(resolveSnapshotPath('https://act-webstatic.mihoyo.com/x.webp', 'teyvat')).toBe(
      'https://act-webstatic.mihoyo.com/x.webp',
    )
  })

  test('leaves other relative paths alone (no silent rewrites)', () => {
    expect(resolveSnapshotPath('something/else.json', 'teyvat')).toBe('something/else.json')
  })
})
