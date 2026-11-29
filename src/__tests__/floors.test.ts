import {
  buildFloorSets,
  type FloorGroupDef,
  isUnderground,
  levelOf,
  namedFloorCode,
} from '@/data/floors'
import { buildPoint } from './factories'

describe('floor codes', () => {
  test('read off the short name, or the name; none when neither carries one', () => {
    expect(namedFloorCode({ name: '大方广之间·图书馆三层', short: 'L2' })).toBe('L2')
    expect(namedFloorCode({ name: '已遭废弃的列车站-B2', short: 'B2' })).toBe('B2')
    expect(namedFloorCode({ name: '梅洛彼得堡·管理区', short: 'b2' })).toBe('B2')
    expect(namedFloorCode({ name: '无覆之间·三层', short: '' })).toBe('B3')
    expect(namedFloorCode({ name: '镜面外的厅堂', short: '' })).toBeUndefined()
  })
})

describe('what counts as underground', () => {
  test('any icon sign but zero, as on the official map', () => {
    expect(isUnderground(buildPoint())).toBe(false)
    expect(isUnderground(buildPoint({ iconSign: 0 }))).toBe(false)
    for (const iconSign of [1, 2, 3]) {
      expect(isUnderground(buildPoint({ iconSign }))).toBe(true)
    }
  })

  test('a depth layer alone does not make a point underground', () => {
    expect(isUnderground(buildPoint({ z: 2 }))).toBe(false)
  })
})

describe('floors of a map', () => {
  const inFloor = (groupId: number, floorId: number) =>
    buildPoint({ id: groupId * 100 + floorId, iconSign: 1, groupId, floorId })

  test('without definitions: every location the points mention, its floors in id order', () => {
    const sets = buildFloorSets([inFloor(7, 30), inFloor(7, 10), inFloor(7, 20), inFloor(8, 50)])
    expect(sets.get(7)?.floors).toEqual([
      { id: 10, name: '', code: 'B1' },
      { id: 20, name: '', code: 'B2' },
      { id: 30, name: '', code: 'B3' },
    ])
    expect(sets.get(8)?.floors.map((floor) => floor.id)).toEqual([50])
  })

  test('with definitions: names and order are the definitions, floors without points included', () => {
    // Listed neither in id order nor with every floor numbered: both come from the definition
    const defs: FloorGroupDef[] = [
      {
        id: 7,
        name: '',
        floors: [
          { id: 30, name: '接待处', short: 'B1' },
          { id: 10, name: '监舍区' },
          { id: 20, name: '无覆之间·三层' },
          { id: 40, name: '空的楼层' },
        ],
      },
    ]
    const sets = buildFloorSets([inFloor(7, 10), inFloor(7, 30)], defs)
    expect(sets.get(7)?.floors).toEqual([
      { id: 30, name: '接待处', code: 'B1' },
      { id: 10, name: '监舍区', code: 'B2' },
      { id: 20, name: '无覆之间·三层', code: 'B3' },
      { id: 40, name: '空的楼层', code: 'B4' },
    ])
  })

  test('a floor the definitions give no code takes a number its siblings leave', () => {
    // The official list of 梅洛彼得堡: the codes do not follow the order, and one floor has none.
    // Numbered by its position alone it would read B2, the code of the floor after it
    const defs: FloorGroupDef[] = [
      {
        id: 20,
        name: '',
        floors: [
          { id: 122, name: '梅洛彼得堡·接待处', short: 'B6' },
          { id: 42, name: '梅洛彼得堡·监舍区', short: '' },
          { id: 110, name: '梅洛彼得堡·管理区', short: 'B2' },
        ],
      },
    ]
    expect(
      buildFloorSets([], defs)
        .get(20)
        ?.floors.map((floor) => floor.code),
    ).toEqual(['B6', 'B1', 'B2'])
  })

  test('a floor the points sit on but the definitions do not list comes last', () => {
    const defs: FloorGroupDef[] = [{ id: 7, name: '', floors: [{ id: 10, name: '接待处' }] }]
    const sets = buildFloorSets([inFloor(7, 10), inFloor(7, 99), inFloor(7, 55)], defs)
    expect(sets.get(7)?.floors).toEqual([
      { id: 10, name: '接待处', code: 'B1' },
      { id: 55, name: '', code: 'B2' },
      { id: 99, name: '', code: 'B3' },
    ])
  })

  test('points outside every location change nothing', () => {
    expect(buildFloorSets([buildPoint(), buildPoint({ iconSign: 1 })]).size).toBe(0)
  })
})

describe('where a point sits', () => {
  const defs: FloorGroupDef[] = [
    {
      id: 7,
      name: '',
      floors: [
        { id: 10, name: '接待处' },
        { id: 20, name: '管理区' },
        { id: 30, name: '生产区' },
      ],
    },
  ]
  const sets = buildFloorSets([], defs)

  test('above ground, with nothing underneath', () => {
    expect(levelOf(buildPoint(), sets)).toEqual({ kind: 'surface' })
  })

  test('above ground, over a layered location', () => {
    const level = levelOf(buildPoint({ groupId: 7 }), sets)
    expect(level).toEqual({ kind: 'surface', below: sets.get(7) })
  })

  test('on a floor of a layered location: which floor, counted from the top', () => {
    const level = levelOf(buildPoint({ iconSign: 1, groupId: 7, floorId: 20 }), sets)
    expect(level).toMatchObject({ kind: 'floor', position: 2, floor: { id: 20, code: 'B2' } })
    expect(level.kind === 'floor' && level.set.floors).toHaveLength(3)
  })

  test('underground outside every layered location, with its depth layer where it has one', () => {
    expect(levelOf(buildPoint({ iconSign: 1 }), sets)).toEqual({ kind: 'underground' })
    expect(levelOf(buildPoint({ iconSign: 2, z: 2 }), sets)).toEqual({
      kind: 'underground',
      layer: 2,
    })
  })

  test('underground on a floor no map knows about', () => {
    expect(levelOf(buildPoint({ iconSign: 1, groupId: 9, floorId: 1 }), sets)).toEqual({
      kind: 'underground',
    })
  })
})
