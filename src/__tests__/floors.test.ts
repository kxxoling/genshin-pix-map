import {
  areaAfterEntranceTap,
  areaAfterTap,
  areaFloorId,
  areaGroupId,
  areaShare,
  buildFloorSets,
  entranceFade,
  entranceShare,
  type FloorGroupDef,
  floorArea,
  floorHeading,
  floorOverlayRect,
  isDimmed,
  isUnderground,
  levelOf,
  NEAR_ZOOM,
  namedFloorCode,
  SURFACE_SHARE,
  sameLocation,
  wayInto,
} from '@/data/floors'
import { buildPoint } from './factories'

describe('where a floor map lies', () => {
  test('the corners in game coords move by the map origin and span the image', () => {
    const rect = floorOverlayRect(
      { file: 'overlays/112.png', left: -100.5, top: 200, right: 149.5, bottom: 800 },
      [24207, 16411],
    )
    expect(rect).toEqual({ x: 24106.5, y: 16611, width: 250, height: 600 })
  })
})

describe('floor codes', () => {
  test('read off the short name, or the name; none when neither carries one', () => {
    expect(namedFloorCode({ name: '大方广之间·图书馆三层', short: 'L2' })).toBe('L2')
    expect(namedFloorCode({ name: '已遭废弃的列车站-B2', short: 'B2' })).toBe('B2')
    expect(namedFloorCode({ name: '梅洛彼得堡·管理区', short: 'b2' })).toBe('B2')
    expect(namedFloorCode({ name: '无覆之间·三层', short: '' })).toBe('B3')
    expect(namedFloorCode({ name: '镜面外的厅堂', short: '' })).toBeUndefined()
  })
})

describe('floor headings', () => {
  test('a floor with a name is its code and name', () => {
    expect(floorHeading({ code: 'B4', name: '梅洛彼得堡·生产区下层' }, 5, 6)).toBe(
      'Underground · B4 梅洛彼得堡·生产区下层',
    )
  })

  test('a floor without a name is its position, unless it is the only floor', () => {
    expect(floorHeading({ code: 'B2', name: '' }, 2, 3)).toBe('Underground · floor 2 of 3')
    expect(floorHeading({ code: 'B1', name: '' }, 1, 1)).toBe('Underground')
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
  // A floor as the app builds it for one that opens through no named point
  const floor = (id: number, name: string, code: string) => ({ id, name, code, entrances: [] })

  test('without definitions: every location the points mention, its floors in id order', () => {
    const sets = buildFloorSets([inFloor(7, 30), inFloor(7, 10), inFloor(7, 20), inFloor(8, 50)])
    expect(sets.get(7)?.floors).toEqual([
      floor(10, '', 'B1'),
      floor(20, '', 'B2'),
      floor(30, '', 'B3'),
    ])
    expect(sets.get(8)?.floors.map((f) => f.id)).toEqual([50])
  })

  test('with definitions: names and order are the definitions, floors without points included', () => {
    // Listed neither in id order nor with every floor numbered: both come from the definition.
    // The map image and the points that open a floor are the definition's too; a floor the
    // definition gives none of them has no image and no such points
    const overlay = { file: 'overlays/30.png', left: 1, top: 2, right: 3, bottom: 4 }
    const defs: FloorGroupDef[] = [
      {
        id: 7,
        name: '',
        floors: [
          { id: 30, name: '接待处', short: 'B1', overlay, entrances: [106342, 106343] },
          { id: 10, name: '监舍区' },
          { id: 20, name: '无覆之间·三层', entrances: [] },
          { id: 40, name: '空的楼层' },
        ],
      },
    ]
    const sets = buildFloorSets([inFloor(7, 10), inFloor(7, 30)], defs)
    expect(sets.get(7)?.floors).toEqual([
      { ...floor(30, '接待处', 'B1'), overlay, entrances: [106342, 106343] },
      floor(10, '监舍区', 'B2'),
      floor(20, '无覆之间·三层', 'B3'),
      floor(40, '空的楼层', 'B4'),
    ])
  })

  test('the entrance marker is where the definition puts it; [0, 0] and nothing mean none', () => {
    const withMarker = buildFloorSets(
      [],
      [{ id: 20, name: '', entrance: [-3542.49, -7072], floors: [{ id: 372, name: '列车站' }] }],
    )
    expect(withMarker.get(20)?.entrance).toEqual({ x: -3542.49, y: -7072 })
    const none = buildFloorSets(
      [],
      [
        { id: 20, name: '', entrance: [0, 0], floors: [{ id: 372, name: '列车站' }] },
        { id: 21, name: '', floors: [{ id: 1, name: '' }] },
      ],
    )
    expect(none.get(20)?.entrance).toBeNull()
    expect(none.get(21)?.entrance).toBeNull()
    // Inferred from the points alone, a location has no entrance marker either
    expect(buildFloorSets([inFloor(7, 10)]).get(7)?.entrance).toBeNull()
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
        ?.floors.map((f) => f.code),
    ).toEqual(['B6', 'B1', 'B2'])
  })

  test('a floor the points sit on but the definitions do not list comes last', () => {
    const defs: FloorGroupDef[] = [
      { id: 7, name: '', entrance: [5, 6], floors: [{ id: 10, name: '接待处' }] },
    ]
    const set = buildFloorSets([inFloor(7, 10), inFloor(7, 99), inFloor(7, 55)], defs).get(7)
    expect(set?.floors).toEqual([
      floor(10, '接待处', 'B1'),
      floor(55, '', 'B2'),
      floor(99, '', 'B3'),
    ])
    // The location keeps its entrance marker
    expect(set?.entrance).toEqual({ x: 5, y: 6 })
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

  test('on a floor of a layered location: which floor, counted from the top, with its map', () => {
    const overlay = { file: 'overlays/20.png', left: 1, top: 2, right: 3, bottom: 4 }
    const sets = buildFloorSets(
      [],
      [{ id: 7, name: '', floors: [{ id: 20, name: '管理区', overlay }] }],
    )
    const level = levelOf(buildPoint({ iconSign: 1, groupId: 7, floorId: 20 }), sets)
    expect(level).toMatchObject({
      kind: 'floor',
      position: 1,
      floor: { id: 20, code: 'B1', overlay },
    })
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

describe('areas', () => {
  test('a floor is an area, named by its location and its floor', () => {
    expect(floorArea(20, 112)).toBe('20:112')
    expect(areaGroupId('20:112')).toBe(20)
    expect(areaFloorId('20:112')).toBe(112)
  })

  test('two areas are the same location when their locations match, whatever the floor', () => {
    expect(sameLocation('7:10', '7:30')).toBe(true)
    expect(sameLocation('7:10', '8:10')).toBe(false)
  })

  test('on the surface everything shows in full', () => {
    expect(areaShare({ underground: false }, null)).toBe(1)
    expect(areaShare({ underground: true, area: '7:10' }, null)).toBe(1)
  })

  test('on a floor: that floor in full, the rest of its location nearly so, the rest faded', () => {
    expect(areaShare({ underground: true, area: '7:10' }, '7:10')).toBe(1)
    // The map has no floor image: the other floors' markers are what leads to those floors
    expect(areaShare({ underground: true, area: '7:30' }, '7:10')).toBe(0.65)
    expect(areaShare({ underground: false }, '7:10')).toBe(0.3)
    expect(areaShare({ underground: true, area: '8:10' }, '7:10')).toBe(0.15)
    expect(areaShare({ underground: true }, '7:10')).toBe(0.15)
  })

  test('underground markers are darkened, except in the location on view', () => {
    expect(isDimmed({ underground: false }, null)).toBe(false)
    expect(isDimmed({ underground: true }, null)).toBe(true)
    // On the floor on view, and on the other floors of its location, colour is what tells
    // the location's markers apart from the rest
    expect(isDimmed({ underground: true, area: '7:10' }, '7:10')).toBe(false)
    expect(isDimmed({ underground: true, area: '7:30' }, '7:10')).toBe(false)
    expect(isDimmed({ underground: true, area: '8:10' }, '7:10')).toBe(true)
    expect(isDimmed({ underground: true }, '7:10')).toBe(true)
  })
})

describe('entrance markers', () => {
  test('in full on the surface and in their own location, faded in any other', () => {
    expect(entranceShare(20, null)).toBe(1)
    // Inside the location the marker is the way out
    expect(entranceShare(20, '20:112')).toBe(1)
    expect(entranceShare(20, '7:10')).toBe(SURFACE_SHARE)
  })

  test('recede at a distance and come forward with the zoom, in full from near zoom on', () => {
    const far = entranceFade(-4)
    expect(far).toBeGreaterThan(0.5)
    expect(far).toBeLessThan(1)
    expect(entranceFade(-3)).toBeGreaterThan(far)
    expect(entranceFade(NEAR_ZOOM)).toBe(1)
    expect(entranceFade(0)).toBe(1)
    // Never below the far share, whatever a map's range
    expect(entranceFade(-6)).toBe(far)
  })
})

describe('the way in', () => {
  // A location of two floors; the first is opened by a mouth and a passage, and names a third
  // point the snapshot does not have
  const sets = buildFloorSets(
    [],
    [
      {
        id: 20,
        name: '',
        floors: [
          { id: 112, name: '测试·上层', entrances: [501, 502, 999] },
          { id: 113, name: '测试·下层' },
        ],
      },
    ],
  )
  const pointById = new Map([
    [501, { x: 10, y: 20 }],
    [502, { x: 30, y: 40 }],
  ])

  test('is the floor of the point, and the points that open it, in the order listed', () => {
    expect(wayInto({ id: 7, groupId: 20, floorId: 112 }, sets, pointById)).toEqual({
      area: '20:112',
      entrances: [
        { x: 10, y: 20 },
        { x: 30, y: 40 },
      ],
    })
  })

  test('leaves the point out where it opens the floor itself, and is nothing where it is the only one', () => {
    expect(wayInto({ id: 501, groupId: 20, floorId: 112 }, sets, pointById)).toEqual({
      area: '20:112',
      entrances: [{ x: 30, y: 40 }],
    })
    expect(wayInto({ id: 502, groupId: 20, floorId: 112 }, sets, pointById)).toEqual({
      area: '20:112',
      entrances: [{ x: 10, y: 20 }],
    })
    const alone = new Map([[999, { x: 0, y: 0 }]])
    expect(wayInto({ id: 999, groupId: 20, floorId: 112 }, sets, alone)).toBeUndefined()
  })

  test('is nothing on a floor without entrances, above a location, or outside one', () => {
    expect(wayInto({ id: 7, groupId: 20, floorId: 113 }, sets, pointById)).toBeUndefined()
    expect(wayInto({ id: 7, groupId: 20 }, sets, pointById)).toBeUndefined()
    expect(wayInto({ id: 7 }, sets, pointById)).toBeUndefined()
    expect(wayInto({ id: 7, groupId: 99, floorId: 112 }, sets, pointById)).toBeUndefined()
  })
})

describe('taps', () => {
  const plain = { underground: false, entrance: false, teleport: false }
  const waypoint = (underground: boolean) => ({
    underground,
    area: '7:10',
    entrance: false,
    teleport: true,
  })
  // A cave mouth above ground that the snapshot names as opening the floor "7:10"
  const mouth = { underground: false, area: '7:10', entrance: true, teleport: false }

  test('a point that is neither a teleport point nor an entrance only selects', () => {
    expect(areaAfterTap(plain, null)).toBeUndefined()
    expect(areaAfterTap({ ...waypoint(true), teleport: false }, '7:30')).toBeUndefined()
  })

  test('a teleport point brings the floor it is on, or the surface', () => {
    expect(areaAfterTap(waypoint(true), null)).toBe('7:10')
    expect(areaAfterTap(waypoint(false), '7:10')).toBeNull()
  })

  test('a cave mouth above ground is a door: down into the floor it opens, and up from it', () => {
    expect(areaAfterTap(mouth, null)).toBe('7:10')
    expect(areaAfterTap(mouth, '7:30')).toBe('7:10')
    expect(areaAfterTap(mouth, '7:10')).toBeNull()
  })

  test('an entrance below ground brings its floor and stays there, like a teleport point', () => {
    const passage = { ...mouth, underground: true }
    expect(areaAfterTap(passage, null)).toBe('7:10')
    expect(areaAfterTap(passage, '7:10')).toBe('7:10')
  })

  test('an entrance marker leads to the first floor listed, and out of any floor of its location', () => {
    const location = { groupId: 20, floors: [{ id: 122 }, { id: 42 }] }
    expect(areaAfterEntranceTap(location, null)).toBe('20:122')
    expect(areaAfterEntranceTap(location, '7:10')).toBe('20:122')
    expect(areaAfterEntranceTap(location, '20:42')).toBeNull()
  })
})
